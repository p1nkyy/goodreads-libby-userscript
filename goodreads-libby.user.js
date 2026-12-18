// ==UserScript==
// @name         Goodreads Libby Results Updated
// @namespace    https://github.com/p1nkyy/goodreads-libby-userscript
// @version      1.3.0
// @description  Searches for the book you are looking at on Goodreads across a list of libraries you enter (OverDrive catalog)
// @author       Dylancyclone (fork with custom library list)
// @match        https://libbyapp.com/interview/menu
// @include      /^https?://.*\.goodreads\.com/book/show.*$/
// @icon         https://www.google.com/s2/favicons?sz=64&domain=libbyapp.com
// @updateURL    https://raw.githubusercontent.com/p1nkyy/goodreads-libby-userscript/main/goodreads-libby.user.js
// @downloadURL  https://raw.githubusercontent.com/p1nkyy/goodreads-libby-userscript/main/goodreads-libby.user.js
// @grant        GM.setValue
// @grant        GM.getValue
// @license      MIT
// ==/UserScript==
window.addEventListener(
	"load",
	function () {
		;(function () {
			"use strict"

			const LIBRARIES_URL = "https://thunder.api.overdrive.com/v2/libraries"

			// Accepts both the new {key, apiKey, name} entries and libraries saved
			// from Libby ({baseKey, _: {activeKey, name}}).
			const normalizeLibraries = (value) => {
				let parsed = value
				if (typeof value === "string") {
					try {
						parsed = JSON.parse(value)
					} catch {
						parsed = []
					}
				}
				if (!Array.isArray(parsed)) return []
				const seen = new Set()
				const out = []
				for (const entry of parsed) {
					let key = ""
					let apiKey = ""
					let name = ""
					if (typeof entry === "string") {
						key = entry.trim()
					} else if (entry && typeof entry === "object") {
						key = String(entry.key || entry.baseKey || "").trim()
						apiKey = String(
							entry.apiKey ||
								(entry._ && entry._.activeKey) ||
								key
						).trim()
						name = String(
							entry.name || (entry._ && entry._.name) || ""
						).trim()
					}
					if (!key || seen.has(key)) continue
					seen.add(key)
					out.push({ key, apiKey: apiKey || key, name })
				}
				return out
			}

			const getLibraries = async () => {
				const raw = await GM.getValue("libraries", "[]")
				return normalizeLibraries(raw)
			}

			const keyFromLine = (line) => {
				const text = String(line).trim()
				if (!text) return ""
				if (!/^https?:\/\//i.test(text)) return text
				try {
					const url = new URL(text)
					const host = url.hostname.toLowerCase().replace(/^www\./, "")
					const parts = url.pathname.split("/").filter(Boolean)
					if (host.endsWith(".overdrive.com")) {
						// Slug-shaped sites: <parent>.overdrive.com/<account>/content/...
						const contentAt = parts.indexOf("content")
						if (contentAt > 0) return decodeURIComponent(parts[contentAt - 1])
						return host.slice(0, -".overdrive.com".length)
					}
					if (host === "libbyapp.com" || host.endsWith(".libbyapp.com")) {
						if ((parts[0] === "search" || parts[0] === "library") && parts[1]) {
							return decodeURIComponent(parts[1])
						}
					}
				} catch {
					return ""
				}
				return ""
			}

			const parseLibrariesFromText = (text, previous) => {
				const prevByKey = new Map(previous.map((lib) => [lib.key, lib]))
				const seen = new Set()
				const out = []
				for (const raw of text.split(/[\n,]+/)) {
					const key = keyFromLine(raw)
					if (!key || seen.has(key)) continue
					seen.add(key)
					const prev = prevByKey.get(key)
					out.push({
						key,
						apiKey: (prev && prev.apiKey) || key,
						name: (prev && prev.name) || "",
					})
				}
				return out
			}

			const fetchLibraryName = async (apiKey) => {
				try {
					const response = await fetch(
						`${LIBRARIES_URL}/${encodeURIComponent(apiKey)}`
					)
					if (!response.ok) return ""
					const data = await response.json()
					return (data && data.name) || ""
				} catch {
					return ""
				}
			}

			const syncLibraries = () => {
				// Grab libraries from libby and remove circular references
				let libraries = unsafeWindow.APP.libraries.all.map((library) => {
					return {
						baseKey: library.baseKey,
						_: { activeKey: library._.activeKey, name: library._.name },
					}
				})
				libraries = JSON.stringify(libraries)
				GM.setValue("libraries", libraries)
			}

			const createLibbyButton = () => {
				let builderDiv = document.createElement("div")
				builderDiv.innerHTML = `
					<div class="summary-list-action">
						<button class="summary-list-action-add-library halo" role="button" type="button">
								<span role="text">Save Libraries (userscript)</span>
						</button>
					</div>
				`.trim()
				let libbySyncButton = builderDiv.firstChild
				libbySyncButton.onclick = syncLibraries
				return libbySyncButton
			}

			const countMedia = (result, typeId) => {
				const facetItems = result && result.facets && result.facets.mediaTypes
					? result.facets.mediaTypes.items
					: null
				if (Array.isArray(facetItems) && facetItems.length) {
					const facet = facetItems.find((item) => item.id === typeId)
					return facet ? facet.totalItems : 0
				}
				const items = result && Array.isArray(result.items) ? result.items : []
				return items.filter(
					(item) => item.type && item.type.id === typeId
				).length
			}

			const renderSearchResults = async (
				libraries,
				searchString,
				targetTable,
				openInOverdrive
			) => {
				targetTable
					.querySelectorAll("tr.libby-result-row")
					.forEach((row) => row.remove())

				if (libraries.length === 0) {
					const row = document.createElement("tr")
					row.className = "libby-result-row"
					const cell = document.createElement("td")
					cell.colSpan = 2
					cell.textContent =
						"No libraries configured yet — open “Edit libraries” below to add some."
					row.appendChild(cell)
					targetTable.appendChild(row)
					return
				}

				const tasks = libraries.map(async (library) => {
					const row = document.createElement("tr")
					row.className = "libby-result-row"
					const nameCell = document.createElement("td")
					nameCell.style.paddingRight = "20px"
					nameCell.textContent = library.name || library.key
					const resultCell = document.createElement("td")
					resultCell.textContent = "searching…"
					row.appendChild(nameCell)
					row.appendChild(resultCell)
					targetTable.appendChild(row)

					const apiKey = library.apiKey || library.key
					let nameChanged = false

					const nameTask = library.name
						? Promise.resolve()
						: fetchLibraryName(apiKey).then((name) => {
								if (name) {
									library.name = name
									nameCell.textContent = name
									nameChanged = true
								}
							})

					const resultTask = (async () => {
						const url = `${LIBRARIES_URL}/${encodeURIComponent(
							apiKey
						)}/media?query=${searchString}`
						let result
						try {
							const response = await fetch(url)
							if (!response.ok) {
								resultCell.textContent =
									response.status === 404
										? "library not found"
										: "error"
								return
							}
							result = await response.json()
						} catch {
							resultCell.textContent = "error"
							return
						}
						const ebookCount = countMedia(result, "ebook")
						const audiobookCount = countMedia(result, "audiobook")
						const link = openInOverdrive
							? `https://${library.key}.overdrive.com/search?query=${searchString}`
							: `https://libbyapp.com/search/${library.key}/search/query-${searchString}/page-1`
						const anchor = document.createElement("a")
						anchor.href = link
						anchor.target = "_blank"
						anchor.rel = "noopener noreferrer"
						anchor.textContent = `${ebookCount || "-"} 📕 / ${
							audiobookCount || "-"
						} 🎧`
						resultCell.textContent = ""
						resultCell.appendChild(anchor)
					})()

					await Promise.all([nameTask, resultTask])
					return nameChanged
				})

				const changed = await Promise.all(tasks)
				if (changed.some(Boolean)) {
					await GM.setValue("libraries", JSON.stringify(libraries))
				}
			}

			const createGoodreadsResults = async () => {
				let builderDiv = document.createElement("div")

				const bookTitleEl = document.querySelector(
					"[data-testid='bookTitle']"
				)
				const bookAuthorEl = document.querySelector("[data-testid='name']")
				const bookTitle = (bookTitleEl ? bookTitleEl.textContent : "").trim()
				const bookAuthor = (bookAuthorEl ? bookAuthorEl.textContent : "").trim()
				const searchString = encodeURIComponent(
					`${bookTitle} ${bookAuthor}`.trim()
				)
				let libraries = await getLibraries()
				let openInOverdrive = JSON.parse(
					await GM.getValue("openInOverdrive", "false")
				)
				builderDiv.innerHTML = `
					<div style="
						background-color: #ececec;
						border: 1px solid black;
						margin-top: 25px;
						padding: 1em;"
					>
						<h3>Libby results</h3>
						<table id="libby-results">
							<tr>
								<th style="margin-right: 20px;">Library</th>
								<th>Results</th>
							</tr>
						</table>
						<details id="libby-library-config" style="margin-top: 10px;">
							<summary style="cursor: pointer;">Edit libraries</summary>
							<p style="margin: 6px 0;">
								Library keys separated by commas or new lines (for example
								<code>your-library, another-library</code>). You can also paste a Libby
								or OverDrive link.
							</p>
							<textarea id="libby-library-input" rows="3" style="width: 100%; box-sizing: border-box;" placeholder="your-library, another-library"></textarea>
							<button type="button" id="libby-library-save">Save</button>
							<span id="libby-library-status" style="margin-left: 8px;"></span>
						</details>
						<div style="margin-top: 10px;">
							<p> Open links in: </p>
							<input type="radio" id="openInLibbyButton" name="openLinksIn" value="libby" ${
								!openInOverdrive ? "checked" : ""
							}>
							<label for="openInLibbyButton">Libby</label>
							<input type="radio" id="openInOverdriveButton" name="openLinksIn" value="overdrive" ${
								openInOverdrive ? "checked" : ""
							}>
							<label for="openInOverdriveButton">Overdrive</label>
						</div>
					</div>
				`.trim()

				let libbyResults = builderDiv.querySelector("#libby-results")
				let configDetails = builderDiv.querySelector("#libby-library-config")
				let libraryInput = builderDiv.querySelector("#libby-library-input")
				let saveButton = builderDiv.querySelector("#libby-library-save")
				let saveStatus = builderDiv.querySelector("#libby-library-status")
				libraryInput.value = libraries.map((library) => library.key).join(", ")
				if (libraries.length === 0) configDetails.open = true

				saveButton.onclick = async () => {
					libraries = parseLibrariesFromText(libraryInput.value, libraries)
					await GM.setValue("libraries", JSON.stringify(libraries))
					libraryInput.value = libraries
						.map((library) => library.key)
						.join(", ")
					saveStatus.textContent =
						libraries.length === 0
							? "Saved (no libraries)."
							: `Saved ${libraries.length} librar${
									libraries.length === 1 ? "y" : "ies"
								}.`
					await renderSearchResults(
						libraries,
						searchString,
						libbyResults,
						openInOverdrive
					)
				}

				let openInLibbyButton = builderDiv.querySelector("#openInLibbyButton")
				openInLibbyButton.onclick = () => {
					openInOverdrive = false
					GM.setValue("openInOverdrive", "false")
					renderSearchResults(
						libraries,
						searchString,
						libbyResults,
						openInOverdrive
					)
				}
				let openInOverdriveButton = builderDiv.querySelector(
					"#openInOverdriveButton"
				)
				openInOverdriveButton.onclick = () => {
					openInOverdrive = true
					GM.setValue("openInOverdrive", "true")
					renderSearchResults(
						libraries,
						searchString,
						libbyResults,
						openInOverdrive
					)
				}

				renderSearchResults(
					libraries,
					searchString,
					libbyResults,
					openInOverdrive
				)

				return builderDiv.firstChild
			}

			/**
			 * Add the buttons
			 * Might outrun the rest of the dom,
			 * so keep retrying until the container is ready
			 */
			const addLibbyButton = () => {
				let container = document.getElementsByClassName(
					"summary-list-section-actions"
				)
				if (container && container[0]) {
					container[0].parentNode.insertBefore(
						createLibbyButton(),
						container[0].nextSibling
					)
				} else {
					setTimeout(addLibbyButton, 10)
				}
			}

			const addGoodreadsResults = async () => {
				let container = document.getElementsByClassName("BookDetails")
				if (container && container[0]) {
					createGoodreadsResults().then(async (goodreadsResults) => {
						const place = () => {
							if (goodreadsResults.isConnected) return
							const current =
								document.getElementsByClassName("BookDetails")[0]
							if (!current || !current.parentNode) return
							current.parentNode.insertBefore(
								goodreadsResults,
								current.nextSibling
							)
						}
						// Inserting before React has hydrated makes Goodreads re-render
						// its page, so wait for React to take over the book details.
						const start = Date.now()
						while (Date.now() - start < 2000) {
							const el = document.getElementsByClassName("BookDetails")[0]
							if (
								el &&
								Object.keys(el).some((key) =>
									key.startsWith("__reactFiber$")
								)
							) break
							await new Promise((resolve) => setTimeout(resolve, 100))
						}
						await new Promise((resolve) => setTimeout(resolve, 150))
						place()
						// Goodreads re-renders can drop the panel; put it back.
						setInterval(place, 1000)
					})
				} else {
					setTimeout(addGoodreadsResults, 10)
				}
			}

			if (unsafeWindow.location.host == "libbyapp.com") {
				addLibbyButton()
			} else if (unsafeWindow.location.host == "www.goodreads.com") {
				addGoodreadsResults()
			}
		})()
	},
	false
)
