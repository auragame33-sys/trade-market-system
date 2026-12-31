// What moves on every page of the documentation: search, keys, clips, steps, pictures, and the trade in the background. No other program is loaded.
(() => {
	"use strict";
	const root = document.documentElement;
	const $ = (selector, from = document) => from.querySelector(selector);
	const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
	const make = (html) => { const box = document.createElement("template"); box.innerHTML = html.trim(); return box.content.firstElementChild; };
	const escape = (text) => text.replace(/[&<>"]/g, (letter) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[letter]);
	// Private windows of some browsers have no storage. Then nothing is remembered, and everything else works.
	const store = {
		get: (key) => { try { return localStorage.getItem(`market.${key}`); } catch { return null; } },
		set: (key, value) => { try { value === null ? localStorage.removeItem(`market.${key}`) : localStorage.setItem(`market.${key}`, value); } catch { /* not remembered */ } },
	};
	const isCalm = () => root.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
	const shared = window.Market = { $, $$, make, escape, store, isCalm, toast, copy };

	function toast(text, tone = "good") {
		const place = $(".toasts") ?? document.body.appendChild(make('<div class="toasts" role="status"></div>'));
		const message = make(`<div class="toast" style="--tone: var(--${tone})">${text}</div>`);
		place.append(message);
		while (place.children.length > 3) place.firstElementChild.remove();
		setTimeout(() => message.remove(), 4200);
	}

	// ------------------------------------------------------------------ dark or light, and moving or still
	function setLook(look) {
		root.dataset.look = look;
		store.set("look", look);
		dispatchEvent(new Event("look"));
	}
	const switchLook = () => setLook(root.dataset.look === "light" ? "dark" : "light");
	// Paper is white, and nobody can unfold anything on it.
	let lookOnScreen, folded;
	addEventListener("beforeprint", () => {
		lookOnScreen = root.dataset.look;
		root.dataset.look = "light";
		folded = $$("details:not([open])");
		folded.forEach((part) => { part.open = true; });
	});
	addEventListener("afterprint", () => {
		root.dataset.look = lookOnScreen;
		folded.forEach((part) => { part.open = false; });
	});
	$$(".switch-look").forEach((button) => button.addEventListener("click", switchLook));
	$$(".switch-motion").forEach((button) => {
		const show = () => { button.textContent = root.dataset.motion === "off" ? "Let the page move" : "Stop all motion"; };
		show();
		button.addEventListener("click", () => {
			root.dataset.motion = root.dataset.motion === "off" ? "on" : "off";
			store.set("motion", root.dataset.motion);
			show();
			dispatchEvent(new Event("motion"));
		});
	});

	// ------------------------------------------------------------------ keys, the same ones as in the market
	const sections = $$(".tabs a");
	function changeSection(step) {
		const at = sections.findIndex((link) => link.hasAttribute("aria-current"));
		location.href = sections[(Math.max(at, 0) + step + sections.length) % sections.length].href;
	}
	let hasKeys = store.get("keys") !== "off";
	$$(".switch-keys").forEach((button) => {
		const show = () => { button.textContent = hasKeys ? "Switch the keys off" : "Switch the keys on"; $(".hints")?.toggleAttribute("hidden", !hasKeys); };
		show();
		button.addEventListener("click", () => { hasKeys = !hasKeys; store.set("keys", hasKeys ? null : "off"); show(); });
	});
	addEventListener("keydown", (event) => {
		if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
			event.preventDefault();
			openSearch();
			return;
		}
		if (!hasKeys || event.ctrlKey || event.metaKey || event.altKey || event.target.closest("input, textarea, select, dialog, [contenteditable]") || $("dialog[open]")) return;
		const actions = { q: () => changeSection(-1), e: () => changeSection(1), t: switchLook, "/": openSearch };
		const action = actions[event.key.toLowerCase()];
		if (action) {
			event.preventDefault();
			action();
		}
	});

	// People need the hints once, and then they are only in the way.
	const hints = $(".hints");
	addEventListener("scroll", () => hints?.classList.toggle("away", scrollY > 240), { passive: true });

	// ------------------------------------------------------------------ search
	/** "GetPlayerId" as "get player id", because that is how Blueprint writes it. */
	const apart = (text) => text.replace(/(\p{Ll}|\d)(?=\p{Lu})/gu, "$1 ");
	const split = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
	/** "coins" and "coin" are the same. */
	const stem = (word) => word.replace(/(?<=..[^s])s$/, "");
	// These words do not say what somebody is looking for.
	const little = new Set("a an and any are as at be been but by can cannot could do does did for from get gets had has have how i if in into is isnt it its just make me my no not of on or our please re s so some t than that the their them then there they this to too up use ve want was we were what when where which who why will with wont work works would you your cant doesnt dont".split(" "));
	/** The words of a question that matter, each of them once. */
	const ask = (text) => {
		const all = split(apart(text)), words = all.filter((word) => !little.has(word));
		return [...new Set((words.length ? words : all).map(stem))];
	};
	let entries;
	const loadSearch = () => entries ? Promise.resolve() : new Promise((resolve) => {
		const script = document.createElement("script");
		script.src = document.body.dataset.search;
		script.onload = () => {
			const plain = (...texts) => ` ${split(texts.join(" ")).map(stem).join(" ")} `;
			// Names of the code can be found in one piece and in single words.
			const both = (...texts) => plain(...texts, ...(texts.join(" ").match(/[\p{L}\p{N}]*\p{Ll}\p{Lu}[\p{L}\p{N}]*/gu) ?? []).map(apart));
			entries ??= window.marketSearch.map((entry) => ({ ...entry, titles: both(entry.title), page2: both(entry.page), hidden: plain(entry.words), all: both(entry.title, entry.page, entry.words, entry.text) }));
			resolve();
		};
		document.head.append(script);
	});
	/** Whole pages first, then short titles, and the lists of all functions and types last, because people rather want to know how something is done. */
	const bonus = (entry, words, phrase) => (entry.anchor ? 0 : 2) - (/^(nodes|types|events)\./.test(entry.file) ? 3 : 0)
		+ (words.length > 1 && entry.all.includes(phrase) ? 3 : 0) + (entry.titles.includes(phrase) ? 3 * phrase.length / entry.titles.length : 0);
	/** Somebody who is still typing has only the start of the word. But the "c" of "C++" is not the start of "coins". */
	const startOf = (word) => word.length > 1 ? ` ${word}` : ` ${word} `;
	/** The parts of all pages that fit, the best one first. */
	function rank(text) {
		const words = ask(text), phrase = ` ${split(apart(text)).map(stem).join(" ")} `;
		// A word that only a few parts have says more than one that nearly all of them have.
		const weights = words.map((word) => Math.log((entries.length + 1) / (entries.filter(({ all }) => all.includes(startOf(word))).length + 1)) + 0.3);
		const rated = entries.map((entry) => {
			let points = 0, most = 0, missing = 0;
			words.forEach((word, index) => {
				const whole = ` ${word} `, start = startOf(word);
				const rating = entry.titles.includes(whole) ? 14 : entry.hidden.includes(whole) ? 11 : entry.titles.includes(start) ? 9 : entry.page2.includes(whole) ? 7 : entry.hidden.includes(start) ? 6 : entry.all.includes(start) ? 3 : word.length > 3 && entry.all.includes(word) ? 1 : 0;
				points += rating * weights[index];
				most += weights[index];
				if (!rating) ++missing;
			});
			return { entry, missing, points: points / most * words.length / (words.length + missing) + bonus(entry, words, phrase) };
		});
		// All words of a short question should be there. A pasted message of the log may have names in it that no page has.
		const good = rated.filter(({ missing }) => missing <= (words.length < 5 ? 0 : words.length * 0.45));
		return (good.length ? good : rated.filter(({ missing }) => missing <= words.length / 2)).sort((a, b) => b.points - a.points).map(({ entry }) => entry);
	}

	let dialog, field, list, chosen = 0;
	function openSearch() {
		if (!dialog) {
			dialog = document.body.appendChild(make(`<dialog class="search" aria-label="Search"><label><svg class="icon"><use href="#i-search"/></svg><span class="unseen">Search</span>
				<input type="search" placeholder="Search, or paste a message from the log" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></label><div class="found" role="listbox"></div></dialog>`));
			field = $("input", dialog);
			list = $(".found", dialog);
			field.addEventListener("input", showFound);
			dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
			dialog.addEventListener("keydown", (event) => {
				const hits = $$(".hit", list);
				if (event.key === "ArrowDown" || event.key === "ArrowUp") {
					event.preventDefault();
					choose((chosen + (event.key === "ArrowDown" ? 1 : -1) + hits.length) % Math.max(hits.length, 1));
				} else if (event.key === "Enter" && hits[chosen]) {
					event.preventDefault();
					hits[chosen].click();
				}
			});
		}
		dialog.showModal();
		field.select();
		loadSearch().then(showFound);
	}
	function choose(index) {
		chosen = index;
		$$(".hit", list).forEach((hit, at) => hit.setAttribute("aria-selected", at === index));
		$$(".hit", list)[index]?.scrollIntoView({ block: "nearest" });
	}
	const address = (entry) => `${entry.file}${entry.anchor ? `#${entry.anchor}` : ""}`;
	function showFound() {
		if (!entries) return;
		const words = ask(field.value);
		if (!words.length) {
			list.innerHTML = "<p>Try <b>outbid</b>, <b>Get Player Id</b> or a whole message from the log.</p>";
			return;
		}
		// Only the start of a word, and never inside of "&lt;".
		const find = (...some) => new RegExp(`(?<![\\p{L}\\p{N}&])(${some.map((word) => `${word}${word.length > 1 ? "(?:s(?![\\p{L}\\p{N}]))?" : "(?![\\p{L}\\p{N}])"}`).join("|")})`, "giu");
		const mark = (text) => escape(text).replace(find(...words), "<mark>$1</mark>");
		list.innerHTML = rank(field.value).slice(0, 24).map((entry) => {
			const at = Math.max(0, ...words.slice(0, 3).map((word) => entry.text.search(find(word))));
			const part = `${at > 50 ? "… " : ""}${entry.text.slice(Math.max(0, at - 40), at + 130)}`;
			return `<a class="hit ${entry.level}" role="option" href="${address(entry)}"><img src="media/items/${entry.item}_small.jpg" alt=""><span><b>${mark(entry.title)}</b><small>${entry.title === entry.page ? "" : `${escape(entry.page)} · `}${mark(part)}</small></span></a>`;
		}).join("") || `<p>Nothing found. <a href="support.html">Get help</a> or use fewer words.</p>`;
		$$(".hit", list).forEach((hit) => hit.addEventListener("click", () => dialog.close()));
		choose(0);
	}
	$$(".find, .find-2").forEach((button) => button.addEventListener("click", openSearch));
	shared.openSearch = (text) => { openSearch(); if (text) { field.value = text; showFound(); } };
	shared.ask = ask;
	/** The best parts of other pages as links. */
	shared.findPages = async (text, most) => {
		await loadSearch();
		const here = `${document.body.dataset.page}.html`;
		return rank(text).filter(({ file }) => file !== here).slice(0, most).map((entry) => `<a href="${address(entry)}">${escape(entry.title === entry.page ? entry.title : `${entry.page}: ${entry.title}`)}</a>`);
	};

	// ------------------------------------------------------------------ menu of small screens
	const menu = $(".menu");
	$(".open-menu")?.addEventListener("click", () => { menu.showModal(); $(".row[aria-current]", menu)?.scrollIntoView({ block: "center", behavior: "instant" }); });
	menu?.addEventListener("click", (event) => { if (event.target === menu || event.target.closest(".close, .row")) menu.close(); });
	const current = $(".shelf .row[aria-current]");
	if (current) $(".shelf").scrollTop = current.offsetTop - 140;

	// ------------------------------------------------------------------ clips play while people can see them
	const seen = new IntersectionObserver((changes) => changes.forEach(({ target, isIntersecting }) => {
		const box = target.closest(".clip");
		if (isIntersecting && !isCalm() && !box.dataset.stopped) play(box);
		else target.pause();
	}), { rootMargin: "80px 0px", threshold: 0.25 });
	function play(box) {
		const film = $("video", box);
		if (!film.src) film.src = film.dataset.src;
		film.play().then(() => box.classList.remove("still"), () => box.classList.add("still"));
	}
	$$(".clip").forEach((box) => {
		const film = $("video", box);
		if (isCalm()) box.classList.add("still");
		seen.observe(film);
		$(".play", box).addEventListener("click", (event) => {
			event.stopPropagation();
			if (film.paused) {
				delete box.dataset.stopped;
				play(box);
			} else {
				box.dataset.stopped = "yes";
				film.pause();
				box.classList.add("still");
			}
		});
	});

	// ------------------------------------------------------------------ a click makes a picture large
	document.addEventListener("click", (event) => {
		const shot = event.target.closest(".shot");
		if (!shot || shot.closest("a.tile")) return;
		const film = $("video", shot);
		const picture = $("img", shot);
		const big = document.body.appendChild(make(`<dialog class="big${picture && picture.naturalWidth < 1000 ? " natural" : ""}" aria-label="Large picture"><button class="round" aria-label="Close"><svg class="icon"><use href="#i-close"/></svg></button></dialog>`));
		big.append(film ? make(`<video src="${film.dataset.src}" poster="${film.poster}" controls autoplay loop muted playsinline></video>`) : make(`<img src="${picture.currentSrc || picture.src}" alt="${escape(picture.alt)}">`));
		big.addEventListener("click", (happened) => { if (!happened.target.closest("video")) big.close(); });
		big.addEventListener("close", () => big.remove());
		big.showModal();
	});

	// ------------------------------------------------------------------ copy code
	async function copy(text, message = "Copied.") {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			const area = document.body.appendChild(Object.assign(document.createElement("textarea"), { value: text }));
			area.select();
			document.execCommand("copy");
			area.remove();
		}
		toast(message);
	}
	document.addEventListener("click", (event) => {
		const button = event.target.closest(".codebox .copy");
		if (button) copy($("code", button.closest(".codebox")).textContent);
	});

	// ------------------------------------------------------------------ steps that are done stay done
	const showProgress = () => {
		const bar = $(".side .progress");
		if (!bar) return;
		// Of two ways to do the same, only the chosen one counts.
		const steps = $$(".step").filter((step) => !step.closest(".way[hidden]"));
		const done = steps.filter((step) => step.classList.contains("done")).length;
		bar.hidden = !done;
		bar.style.setProperty("--done", `${100 * done / steps.length}%`);
		$("span", bar).textContent = `${done} of ${steps.length} done`;
	};
	$$(".steps").forEach((steps, index) => {
		const key = `done.${document.body.dataset.page}.${index}`;
		const done = new Set((store.get(key) ?? "").split(",").filter(Boolean));
		const all = $$(":scope > .step", steps);
		const show = () => {
			all.forEach((step, at) => {
				step.classList.toggle("done", done.has(String(at)));
				$(".number", step).setAttribute("aria-pressed", done.has(String(at)));
			});
			showProgress();
		};
		all.forEach((step, at) => $(".number", step).addEventListener("click", () => {
			done.has(String(at)) ? done.delete(String(at)) : done.add(String(at));
			store.set(key, done.size ? [...done].join(",") : null);
			show();
			if (done.size === all.length) toast("All steps done. Well played.");
		}));
		show();
	});

	$$(".checks").forEach((list, index) => {
		const key = `checked.${document.body.dataset.page}.${index}`;
		const boxes = $$("input", list);
		const done = new Set((store.get(key) ?? "").split(",").filter(Boolean));
		boxes.forEach((box, at) => {
			box.checked = done.has(String(at));
			box.addEventListener("change", () => {
				box.checked ? done.add(String(at)) : done.delete(String(at));
				store.set(key, done.size ? [...done].join(",") : null);
				if (done.size === boxes.length) toast("Everything is checked.");
			});
		});
	});

	// ------------------------------------------------------------------ on this page
	const parts = $$(".side .parts a");
	if (parts.length) {
		const heads = parts.map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1))));
		const list = $(".side .parts ul");
		let waiting = false, last = -1;
		const find = () => {
			waiting = false;
			const atEnd = innerHeight + scrollY > document.documentElement.scrollHeight - 60;
			const here = atEnd ? heads.length - 1 : heads.findLastIndex((head) => head && head.getBoundingClientRect().top < innerHeight * 0.32);
			parts.forEach((link, index) => link.classList.toggle("here", index === here));
			if (here === last || here < 0) return;
			last = here;
			// A long list follows the reader.
			const frame = list.getBoundingClientRect(), mark = parts[here].getBoundingClientRect();
			if (mark.bottom > frame.bottom) list.scrollTop += mark.bottom - frame.bottom + 40;
			if (mark.top < frame.top) list.scrollTop -= frame.top - mark.top + 40;
		};
		addEventListener("scroll", () => { if (!waiting) { waiting = true; requestAnimationFrame(find); } }, { passive: true });
		find();
	}
	// ------------------------------------------------------------------ ways, numbers on pictures, sliders
	$$(".ways").forEach((ways) => {
		const buttons = $$(".choose button", ways);
		const show = (index, isChosen) => {
			buttons.forEach((button, at) => { button.setAttribute("aria-selected", at === index); button.tabIndex = at === index ? 0 : -1; });
			$$(":scope > .way", ways).forEach((way, at) => { way.hidden = at !== index; });
			if (isChosen) store.set("way", buttons[index].textContent);
			showProgress();
		};
		buttons.forEach((button, index) => {
			button.addEventListener("click", () => show(index, true));
			button.addEventListener("keydown", (event) => {
				const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
				if (step) { const next = (index + step + buttons.length) % buttons.length; show(next, true); buttons[next].focus(); }
			});
		});
		show(Math.max(0, buttons.findIndex((button) => button.textContent === store.get("way"))));
	});
	// A link into a folded part or into another way opens it.
	const unfold = () => {
		const target = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
		if (!target) return;
		for (let part = target; part; part = part.parentElement) {
			if (part.tagName === "DETAILS") part.open = true;
			if (part.matches(".way[hidden]")) $$(":scope > .choose button", part.parentElement)[$$(":scope > .way", part.parentElement).indexOf(part)].click();
		}
		target.scrollIntoView();
	};
	addEventListener("hashchange", unfold);
	unfold();
	$$(".spots").forEach((spots) => {
		const pairs = $$(".spot", spots).map((spot, index) => [spot, $$("ol > li", spots)[index]]);
		pairs.forEach(([spot, line]) => {
			const light = (isOn) => () => pairs.forEach(([a, b]) => [a, b].forEach((part) => part.classList.toggle("on", isOn && a === spot)));
			[spot, line].forEach((part) => { part.addEventListener("pointerenter", light(true)); part.addEventListener("pointerleave", light(false)); });
			spot.addEventListener("focus", light(true));
			spot.addEventListener("click", () => { light(true)(); line.scrollIntoView({ block: "nearest", behavior: isCalm() ? "auto" : "smooth" }); });
		});
	});
	$$(".compare").forEach((compare) => {
		const slider = $("input", compare);
		slider.addEventListener("input", () => compare.style.setProperty("--cut", `${slider.value}%`));
		if (!isCalm()) {
			// Shows once that it moves.
			new IntersectionObserver((changes, observer) => {
				if (!changes[0].isIntersecting) return;
				observer.disconnect();
				const start = performance.now();
				const move = (now) => {
					const time = Math.min((now - start) / 1500, 1);
					if (compare.matches(":active")) return;
					slider.value = 50 + 26 * Math.sin(time * Math.PI * 2) * (1 - time);
					slider.dispatchEvent(new Event("input"));
					if (time < 1) requestAnimationFrame(move);
				};
				requestAnimationFrame(move);
			}, { threshold: 0.6 }).observe(compare);
		}
	});
	// The drawings move without this program, so they have to be told to stop.
	const drawings = $$(".drawing svg");
	const holdDrawings = () => drawings.forEach((drawing) => isCalm() ? drawing.pauseAnimations() : drawing.unpauseAnimations());
	holdDrawings();
	addEventListener("motion", holdDrawings);
	const revealed = new IntersectionObserver((changes) => changes.forEach(({ target, isIntersecting }) => { if (isIntersecting) { target.classList.add("in"); revealed.unobserve(target); } }), { rootMargin: "0px 0px -8% 0px" });
	$$(".reveal").forEach((part) => revealed.observe(part));

	// ------------------------------------------------------------------ the trade in the background: items come from sellers, go through the page, and leave to buyers. Coins go the other way.
	const canvas = $("#scene");
	const names = ["embercoupe", "ironclad900", "dustrunner250", "nightjargt", "razorwing1100", "toolbox", "racehelmet", "breezescooter", "v12engine", "juniperhatch"];
	const colors = { embercoupe: "#b583ff", ironclad900: "#b583ff", dustrunner250: "#5aa9ff", nightjargt: "#ff9d3b", razorwing1100: "#ff9d3b", toolbox: "#5aa9ff", racehelmet: "#b583ff", breezescooter: "#b4bec9", v12engine: "#ff9d3b", juniperhatch: "#5aa9ff" };
	if (canvas && innerWidth > 700) {
		const pen = canvas.getContext("2d");
		const pictures = names.map((name) => { const picture = new Image(); picture.src = `media/items/${name}_small.jpg`; return picture; });
		let width, height, lanes, trades = [], last = 0, isRunning = false, count = 0;
		const isHome = document.body.classList.contains("home");
		const resize = () => {
			const dots = Math.min(devicePixelRatio || 1, 1.5);
			width = innerWidth;
			height = innerHeight;
			canvas.width = width * dots;
			canvas.height = height * dots;
			pen.setTransform(dots, 0, 0, dots, 0, 0);
			const rows = [0.4, 0.6, 0.78, 0.93];
			// Every lane goes from one seller on the left to another buyer on the right.
			lanes = rows.map((row, index) => ({ from: [width * (0.012 + 0.02 * (index % 2)), height * row], to: [width * (0.988 - 0.02 * (index % 2)), height * rows[(index + 2) % rows.length]], glow: [0, 0] }));
			if (!isRunning) draw(performance.now(), true);
		};
		const pointOn = (lane, at) => {
			const [x0, y0] = lane.from, [x1, y1] = lane.to, bend = (x1 - x0) * 0.42, back = 1 - at;
			const mix = (a, b, c, d) => back ** 3 * a + 3 * back * back * at * b + 3 * back * at * at * c + at ** 3 * d;
			return [mix(x0, x0 + bend, x1 - bend, x1), mix(y0, y0, y1, y1)];
		};
		const start = (at = 0) => { const lane = lanes[count % lanes.length]; trades.push({ lane, item: (count * 3 + (count >> 2)) % names.length, at, speed: 0.045 + 0.012 * (count % 3) }); ++count; };
		function draw(now, isStill) {
			const isLight = root.dataset.look === "light";
			const step = Math.min((now - last) / 1000, 0.1);
			last = now;
			pen.clearRect(0, 0, width, height);
			pen.lineWidth = 1.2;
			for (const lane of lanes) {
				const [x0, y0] = lane.from, [x1, y1] = lane.to, bend = (x1 - x0) * 0.42;
				pen.strokeStyle = isLight ? "rgba(60, 74, 92, .22)" : "rgba(163, 173, 185, .2)";
				pen.setLineDash([3, 9]);
				pen.beginPath();
				pen.moveTo(x0, y0);
				pen.bezierCurveTo(x0 + bend, y0, x1 - bend, y1, x1, y1);
				pen.stroke();
				pen.setLineDash([]);
				[lane.from, lane.to].forEach(([x, y], end) => {
					lane.glow[end] = Math.max(0, lane.glow[end] - step * 0.9);
					pen.strokeStyle = isLight ? "rgba(122, 88, 0, .55)" : "rgba(255, 212, 71, .6)";
					pen.beginPath();
					pen.arc(x, y, 6 + lane.glow[end] * 9, 0, 7);
					pen.stroke();
					pen.fillStyle = isLight ? "rgba(122, 88, 0, .5)" : "rgba(255, 212, 71, .75)";
					pen.beginPath();
					pen.arc(x, y, 3, 0, 7);
					pen.fill();
				});
			}
			for (const trade of trades) {
				if (!isStill) trade.at += step * trade.speed;
				const [x, y] = pointOn(trade.lane, Math.min(trade.at, 1));
				const fade = Math.min(1, trade.at * 14, (1 - trade.at) * 14);
				const picture = pictures[trade.item];
				if (fade > 0 && picture.complete && picture.naturalWidth) {
					const w = isHome ? 96 : 78, h = w / 2;
					pen.globalAlpha = fade;
					pen.save();
					pen.beginPath();
					pen.roundRect(x - w / 2, y - h / 2, w, h, 6);
					pen.clip();
					pen.drawImage(picture, x - w / 2, y - h / 2, w, h);
					pen.restore();
					pen.strokeStyle = colors[names[trade.item]];
					pen.lineWidth = 1.4;
					pen.beginPath();
					pen.roundRect(x - w / 2, y - h / 2, w, h, 6);
					pen.stroke();
					pen.globalAlpha = 1;
				}
				// The coins of the buyer go back to the seller.
				for (let coin = 0; coin < 3; ++coin) {
					const at = 1 - trade.at * 1.12 + coin * 0.014;
					if (at > 0 && at < 1) {
						const [cx, cy] = pointOn(trade.lane, at);
						pen.fillStyle = isLight ? "#c79200" : "#ffd447";
						pen.globalAlpha = Math.min(1, at * 12, (1 - at) * 12);
						pen.beginPath();
						pen.arc(cx, cy + 30, 3.4, 0, 7);
						pen.fill();
						pen.globalAlpha = 1;
					}
				}
				if (trade.at > 0.94 && !trade.arrived) { trade.arrived = true; trade.lane.glow[1] = 1; }
			}
			trades = trades.filter((trade) => trade.at < 1.05);
			while (trades.length < 5) start(trades.length ? Math.max(0, Math.min(...trades.map((trade) => trade.at)) - 0.24) : 0.8);
		}
		const run = (now) => {
			if (!isRunning) return;
			// Half of the pictures are enough for something this slow.
			if (now - last > 30) draw(now, false);
			requestAnimationFrame(run);
		};
		const check = () => {
			const should = !isCalm() && !document.hidden;
			if (should && !isRunning) { isRunning = true; last = performance.now(); requestAnimationFrame(run); }
			if (!should) { isRunning = false; draw(performance.now(), true); }
		};
		resize();
		for (const at of [0.86, 0.66, 0.45, 0.24, 0.05]) start(at);
		addEventListener("resize", resize);
		["visibilitychange"].forEach((name) => document.addEventListener(name, check));
		["look", "motion"].forEach((name) => addEventListener(name, () => { check(); if (!isRunning) draw(performance.now(), true); }));
		Promise.all(pictures.map((picture) => picture.decode().catch(() => null))).then(check);
	}
})();
