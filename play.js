// The parts of the documentation that people can play with. Each one sits in a box with data-play and works with the rules of the real market.
(() => {
	"use strict";
	const { $, $$, make, escape, store, isCalm, copy, openSearch, ask, findPages } = window.Market;
	const number = (value) => Math.round(value).toLocaleString("en-US");
	const coins = (value) => `<span class="amount"><svg><use href="#i-coin"/></svg>${number(value)}</span>`;
	const pick = (list) => list[Math.floor(Math.random() * list.length)];
	const between = (low, high) => low + Math.random() * (high - low);
	/** The addresses of pictures as the page itself has them, because they carry a version. */
	const picture = (item, isSmall) => `media/items/${item}${isSmall ? "_small" : ""}.jpg`;

	// ------------------------------------------------------------------ the rules, as in PMarketRules.cpp
	const steps = [[0, 1], [50, 5], [200, 10], [500, 50], [1000, 100], [10000, 250], [50000, 500], [100000, 1000]];
	const stepAt = (price) => steps.findLast(([from]) => from <= price)[1];
	function roundUp(price) {
		for (let index = steps.findLastIndex(([from]) => from <= price); ; ++index) {
			const result = Math.ceil(price / steps[index][1]) * steps[index][1];
			// Above the end of this group, the larger step of the next one counts.
			if (!steps[index + 1] || result < steps[index + 1][0]) return result;
			price = Math.max(price, steps[index + 1][0]);
		}
	}
	const lowestBid = ({ bid, start, max = Infinity, buyNow = 0 }) => bid === 0 ? start : bid >= max ? 0 : Math.min(roundUp(bid + stepAt(bid)), max, buyNow || Infinity);
	const taxOf = (price, basisPoints = 500) => Math.floor(price / 10000) * basisPoints + Math.floor((price % 10000) * basisPoints / 10000);
	const timeText = (ms) => { const all = Math.ceil(Math.max(ms, 0) / 1000); return all >= 3600 ? `${Math.floor(all / 3600)} h ${Math.floor(all / 60) % 60} min` : all >= 60 ? `${Math.floor(all / 60)} min ${all % 60} s` : `${all} s`; };

	const goods = {
		embercoupe: ["Ember Coupe", "epic", 88, "Car", "420 hp", 19000], nightjargt: ["Nightjar GT", "legendary", 93, "Car", "640 hp", 68000], harvestpickup: ["Harvest Pickup", "common", 69, "Car", "95 hp", 900],
		dunecrest4x4: ["Dunecrest 4x4", "epic", 84, "Car", "285 hp", 9500], juniperhatch: ["Juniper Hatch", "rare", 78, "Car", "110 hp", 2800], ironclad900: ["Ironclad 900", "epic", 86, "Bike", "72 hp", 13000],
		razorwing1100: ["Razorwing 1100", "legendary", 91, "Bike", "198 hp", 52000], dustrunner250: ["Dustrunner 250", "rare", 80, "Bike", "39 hp", 3600], breezescooter: ["Breeze Scooter", "common", 71, "Bike", "9 hp", 1000],
		sportexhaust: ["Sport Exhaust", "common", 73, "Part", "Titanium", 1300], twinturbo: ["Twin Turbo", "epic", 85, "Part", "+180 hp", 12500], v12engine: ["V12 Engine", "legendary", 90, "Part", "780 hp", 46000],
		forgedwheels: ["Forged Wheels", "rare", 81, "Part", "19 inch", 4500], toolbox: ["Toolbox", "rare", 79, "Gear", "96 tools", 3300], racehelmet: ["Race Helmet", "epic", 87, "Gear", "Carbon", 17500],
	};
	const gem = (rarity) => `<svg class="gem"><use href="#i-${rarity}"/></svg>`;
	const rarityName = { common: "Common", rare: "Rare", epic: "Epic", legendary: "Legendary" };
	function card(item, extra = "") {
		const [name, rarity, rating, kind, fact] = goods[item];
		return `<div class="itemcard ${rarity}"${extra}><img src="${picture(item)}" alt="" width="640" height="320"><div class="name"><small>${gem(rarity)}${rarityName[rarity]}</small><b>${name}</b><small>${kind} · ${fact}</small></div><div class="rating"><b>${rating}</b><small>RATING</small></div></div>`;
	}

	/** Changes a part of a page without taking the focus away from what somebody uses. */
	function show(place, html) {
		if (place.shown === html) return;
		place.shown = html;
		const key = document.activeElement && place.contains(document.activeElement) ? document.activeElement.dataset.do : null;
		place.innerHTML = html;
		if (key) $(`[data-do="${CSS.escape(key)}"]`, place)?.focus({ preventScroll: true });
	}
	/** A picture of the item flies from one place to another. */
	function fly(item, from, to) {
		if (isCalm() || !from || !to) return;
		const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
		const flyer = document.body.appendChild(make(`<img class="flyer" src="${picture(item)}" alt="" style="left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px">`));
		flyer.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${Math.max(0.12, b.width / a.width)})`, opacity: 0.9 }], { duration: 620, easing: "cubic-bezier(.3,.7,.2,1)" }).onfinish = () => flyer.remove();
	}

	// ------------------------------------------------------------------ the small market of the first page
	function market(box) {
		const now = () => performance.now();
		const me = { coins: 100000, items: ["ironclad900", "breezescooter", "toolbox"], inbox: [] };
		let tab = "Browse", chosen, price = 0, ask = null, nextId = 0;
		const listings = [];
		const add = (item, seconds, mine) => {
			const worth = goods[item][5];
			const start = roundUp(worth * between(0.52, 0.7));
			const listing = { id: ++nextId, item, start, buyNow: roundUp(worth * between(0.98, 1.12)), bid: 0, isMine: false, isHighest: false, myBid: 0, max: worth * 10, ends: now() + seconds * 1000, state: "active", ...mine };
			if (!mine && Math.random() < 0.6) listing.bid = roundUp(start * between(1, 1.2));
			listings.push(listing);
			listings.sort((a, b) => a.ends - b.ends);
			return listing;
		};
		const names = Object.keys(goods).filter((item) => !me.items.includes(item));
		names.slice(0, 7).forEach((item, index) => add(item, 95 + index * 160 + between(0, 80)));

		box.classList.add("mini");
		box.innerHTML = `<div class="mini-top"><b>Garage Market</b><div class="mini-tabs" role="tablist"></div><span class="mini-coins"></span></div><div class="mini-body"><div class="mini-list"></div><div class="mini-item"></div></div>
			<div class="mini-game"><span>Your game's inventory</span><div class="mini-items"></div></div><div class="mini-alerts" role="status"></div>`;
		const [tabs, purse, list, detail, bag, alerts] = [".mini-tabs", ".mini-coins", ".mini-list", ".mini-item", ".mini-items", ".mini-alerts"].map((name) => $(name, box));
		const alert = (text, tone = "good") => {
			const line = make(`<div class="toast" style="--tone: var(--${tone})">${text}</div>`);
			alerts.prepend(line);
			while (alerts.children.length > 2) alerts.lastElementChild.remove();
			setTimeout(() => line.remove(), 5200);
		};
		const choose = (listing) => { chosen = listing; price = listing ? lowestBid(listing) : 0; };
		const lane = (listing) => listing.isMine ? '<em class="info">Your item</em>' : listing.state === "bought" ? '<em class="good">Bought</em>' : listing.state === "sold" ? "<em>Sold</em>" : listing.isHighest ? '<em class="good">Highest bid</em>' : listing.myBid ? '<em class="bad">Outbid</em>' : "";

		function drawList() {
			if (tab === "Sell") {
				show(list, me.items.length ? `<div class="mini-head"><span>Item</span><span>Usual price</span></div>${me.items.map((item, index) => `<button class="mini-row sell ${goods[item][1]}" data-do="pick ${index}" aria-pressed="${ask?.index === index}"><img src="${picture(item, true)}" alt=""><span><b>${goods[item][0]}</b><small>${gem(goods[item][1])}${goods[item][2]} · ${goods[item][3]}</small></span><span>${number(goods[item][5])}</span></button>`).join("")}` : '<p class="mini-empty">You have nothing left to sell. Buy something first.</p>');
				return;
			}
			show(list, `<div class="mini-head"><span>Item</span><span>Time left</span><span>Highest bid</span><span>Buy now</span></div>${listings.map((listing) => {
				const [name, rarity, rating, kind] = goods[listing.item];
				return `<button class="mini-row ${rarity}" data-do="row ${listing.id}" aria-pressed="${listing === chosen}"><img src="${picture(listing.item, true)}" alt=""><span><b>${name}</b><small>${gem(rarity)}${rating} · ${kind} ${lane(listing)}</small></span><span class="time">${listing.state === "active" ? timeText(listing.ends - now()) : "Ended"}</span><span class="${listing.bid ? "" : "soft"}">${number(listing.bid || listing.start)}</span><span>${number(listing.buyNow)}</span></button>`;
			}).join("")}`);
		}
		const stepper = (name, value, isOn = true) => `<div class="mini-step"><span>${name}</span><button data-do="less ${name}" aria-label="Less"${isOn ? "" : " disabled"}>−</button><b>${number(value)}</b><button data-do="more ${name}" aria-label="More"${isOn ? "" : " disabled"}>+</button></div>`;
		function drawDetail() {
			if (tab === "Sell") {
				if (!ask || !me.items[ask.index]) { show(detail, '<p class="mini-empty">Choose what you want to sell.</p>'); return; }
				const item = me.items[ask.index];
				const get = (value) => number(value - taxOf(value));
				show(detail, `${card(item)}<div class="mini-form"><p>Players bid from the start price upwards. Whoever pays the buy now price gets the item at once.</p>${stepper("Start price", ask.start)}${stepper("Buy now price", ask.buyNow)}<p>You receive ${get(ask.start)} to ${get(ask.buyNow)} coins, after 5% tax.</p><button class="button main" data-do="list">Put up for sale</button></div>`);
				return;
			}
			if (!chosen) { show(detail, '<p class="mini-empty">Choose an item.</p>'); return; }
			const { item, bid, start, buyNow, state, isHighest, isMine, myBid } = chosen;
			const lowest = lowestBid(chosen);
			const canPay = price <= me.coins + (isHighest ? bid : 0);
			const text = isMine ? "This is your item. Players can see it now." : state === "bought" ? '<span class="good">You bought this. Collect it now.</span>' : state === "collected" ? '<span class="good">You bought this. It went into your inventory.</span>'
				: state === "sold" ? "Another player has bought this." : isHighest ? '<span class="good">You have the highest bid.</span>' : myBid ? `<span class="bad">Outbid. Your last bid was ${number(myBid)}.</span>` : `The lowest possible bid is ${number(lowest)}.`;
			show(detail, `${card(item)}<div class="mini-form"><dl><div><dt>${bid ? "Highest bid" : "Start price"}</dt><dd>${coins(bid || start)}</dd></div><div><dt>Buy now</dt><dd>${coins(buyNow)}</dd></div></dl><p>${text}</p>${state === "bought" ? '<button class="button main" data-do="collect">Collect</button>'
				: state === "active" && !isMine ? `${stepper("Your bid", price)}<button class="button main" data-do="bid"${canPay ? "" : " disabled"}>${canPay ? isHighest ? "Raise your bid" : "Place bid" : "Not enough coins"}</button><button class="button" data-do="buy"${me.coins + (isHighest ? bid : 0) >= buyNow ? "" : " disabled"}>Buy now for ${number(buyNow)}</button>` : ""}</div>`);
		}
		function draw() {
			show(tabs, ["Browse", "Sell"].map((name) => `<button role="tab" data-do="tab ${name}" aria-selected="${name === tab}">${name}</button>`).join(""));
			const held = listings.reduce((sum, listing) => sum + (listing.isHighest && listing.state === "active" ? listing.bid : 0), 0);
			show(purse, `${coins(me.coins)}${held ? `<small>${number(held)} held for bids</small>` : ""}`);
			show(bag, me.items.map((item) => `<img class="${goods[item][1]}" src="${picture(item, true)}" alt="${goods[item][0]}" title="${goods[item][0]}">`).join("") || "<small>empty</small>");
			drawList();
			drawDetail();
		}

		function finish(listing, isBuyer) {
			listing.state = isBuyer ? "bought" : "sold";
			listing.endedAt = now();
			if (listing.isMine) {
				const paid = listing.bid - taxOf(listing.bid);
				me.coins += paid;
				alert(`Sold: ${goods[listing.item][0]} for ${number(listing.bid)} coins. You received ${number(paid)} after tax.`);
			}
		}
		const actions = {
			tab: (name) => { tab = name; if (tab === "Sell" && me.items.length) actions.pick("0"); },
			row: (id) => choose(listings.find((listing) => listing.id === Number(id))),
			pick: (index) => { const worth = goods[me.items[index]][5]; ask = { index: Number(index), start: roundUp(worth * 0.7), buyNow: roundUp(worth) }; },
			more: (name) => change(name, 1), less: (name) => change(name, -1),
			bid: () => {
				// The coins of an own bid count: raising it only takes the difference.
				me.coins -= price - (chosen.isHighest ? chosen.bid : 0);
				Object.assign(chosen, { bid: price, myBid: price, isHighest: true, answerAt: now() + between(3500, 7000) });
				if (price >= chosen.buyNow) { finish(chosen, true); alert(`You bought ${goods[chosen.item][0]} for ${number(price)} coins.`); } else { alert("You have the highest bid."); price = lowestBid(chosen); }
			},
			buy: () => {
				me.coins -= chosen.buyNow - (chosen.isHighest ? chosen.bid : 0);
				Object.assign(chosen, { bid: chosen.buyNow, myBid: chosen.buyNow, isHighest: true });
				finish(chosen, true);
				alert(`You bought ${goods[chosen.item][0]} for ${number(chosen.buyNow)} coins.`);
			},
			collect: () => { fly(chosen.item, $(".itemcard", detail), bag.lastElementChild ?? bag); me.items.push(chosen.item); chosen.state = "collected"; alert(`${goods[chosen.item][0]} is in your inventory now.`); },
			list: () => {
				const [item] = me.items.splice(ask.index, 1);
				fly(item, bag.children[ask.index], $(".itemcard", detail));
				const listing = add(item, 600, { isMine: true, start: ask.start, buyNow: ask.buyNow });
				listing.answerAt = now() + between(4500, 8000);
				ask = null;
				tab = "Browse";
				choose(listing);
				alert("Your item is for sale.");
			},
		};
		function change(name, way) {
			const move = (value) => way > 0 ? roundUp(value + stepAt(value)) : roundUp(value - stepAt(value - 1));
			if (name === "Your bid") price = Math.min(Math.max(move(price), lowestBid(chosen)), chosen.buyNow);
			else if (name === "Start price") ask.start = Math.max(1, Math.min(move(ask.start), ask.buyNow - 1));
			else ask.buyNow = Math.max(move(ask.buyNow), roundUp(ask.start + 1));
		}
		box.addEventListener("click", (event) => {
			const button = event.target.closest("[data-do]");
			if (!button) return;
			const [name, ...rest] = button.dataset.do.split(" ");
			actions[name](rest.join(" "));
			draw();
			if (name === "row" && innerWidth < 700) detail.scrollIntoView({ block: "nearest", behavior: isCalm() ? "auto" : "smooth" });
		});
		box.addEventListener("keydown", (event) => {
			const way = { ArrowDown: 1, ArrowUp: -1 }[event.key];
			const row = way && event.target.closest(".mini-row");
			if (!row) return;
			event.preventDefault();
			const next = way > 0 ? row.nextElementSibling : row.previousElementSibling;
			if (next?.matches(".mini-row")) { next.click(); $(`[data-do="${next.dataset.do}"]`, list)?.focus(); }
		});

		/** What other players do. */
		function live() {
			const time = now();
			for (const listing of listings) {
				if (listing.state !== "active") continue;
				if (listing.answerAt && time > listing.answerAt) {
					listing.answerAt = 0;
					if (listing.isMine) { listing.bid = listing.buyNow; finish(listing, false); continue; }
					// Somebody bids more, but only until the item costs what it is worth.
					if (listing.isHighest && lowestBid(listing) < goods[listing.item][5] * 0.96) {
						me.coins += listing.bid;
						listing.bid = lowestBid(listing);
						listing.isHighest = false;
						alert(`Outbid: somebody offers ${number(listing.bid)} coins for ${goods[listing.item][0]}. Your coins are back.`, "bad");
						if (listing === chosen) price = lowestBid(listing);
					}
				} else if (!listing.isMine && !listing.isHighest && Math.random() < 0.02 && lowestBid(listing) < goods[listing.item][5]) {
					listing.bid = lowestBid(listing);
					if (listing === chosen) price = Math.max(price, lowestBid(listing));
				}
				if (listing.ends < time) {
					if (listing.isHighest) { finish(listing, true); alert(`You bought ${goods[listing.item][0]} for ${number(listing.bid)} coins.`); } else finish(listing, false);
				}
			}
			// What has ended leaves after a while, and something new comes.
			const old = listings.findIndex((listing) => (listing.state === "sold" || listing.state === "collected") && listing !== chosen && time - listing.endedAt > 6000);
			if (old >= 0) listings.splice(old, 1);
			if (listings.length < 7) {
				const free = Object.keys(goods).filter((item) => !me.items.includes(item) && !listings.some((listing) => listing.item === item));
				add(pick(free), between(400, 1500));
			}
		}
		choose(listings[1]);
		draw();
		let isSeen = false;
		new IntersectionObserver(([{ isIntersecting }]) => { isSeen = isIntersecting; }).observe(box);
		setInterval(() => { if (isSeen && !document.hidden) { live(); draw(); } }, 1000);
	}

	// ------------------------------------------------------------------ a whole trade, step by step
	function trade(box) {
		const people = { mia: { name: "Mia", role: "Seller" }, market: { name: "The market", role: "holds" }, leo: { name: "Leo", role: "Buyer" }, zoe: { name: "Zoe", role: "Another player" } };
		const scenes = [
			["Before", "Mia has a car that she does not need any more. Leo and Zoe have coins.", "", { item: "mia", mia: 2000, leo: 25000, zoe: 12000, market: 0 }],
			["Mia puts the car up for sale", "It leaves her inventory at once. The market keeps it, so she cannot sell it twice, trade it away or lose it.", "Remove Item for Mia", { item: "market", mia: 2000, leo: 25000, zoe: 12000, market: 0 }],
			["Leo bids 11,250 coins", "The coins leave his purse and wait in the market. So every bid can really be paid.", "Remove Coins for Leo", { item: "market", mia: 2000, leo: 13750, zoe: 12000, market: 11250 }],
			["Zoe bids 11,500 coins", "Leo is outbid. He gets an alert, and all his coins come back by themselves.", "Remove Coins for Zoe, Add Coins for Leo", { item: "market", mia: 2000, leo: 25000, zoe: 500, market: 11500 }],
			["Leo pays the Buy Now price", "20,250 coins, and the car is his. Zoe gets her coins back.", "Remove Coins for Leo, Add Coins for Zoe", { item: "market", mia: 2000, leo: 4750, zoe: 12000, market: 20250 }],
			["Mia is paid", "She gets 19,238 coins. The tax of 5 percent, 1,012 coins, leaves the game. That keeps prices healthy.", "Add Coins for Mia", { item: "market", mia: 21238, leo: 4750, zoe: 12000, market: 0 }],
			["Leo collects his car", "It moves out of his inbox and into his inventory. If your game wants, this happens by itself.", "Add Item for Leo", { item: "leo", mia: 21238, leo: 4750, zoe: 12000, market: 0 }],
		];
		let at = 0;
		box.classList.add("stage");
		box.innerHTML = `<div class="stage-people">${Object.entries(people).map(([id, { name, role }]) => `<div class="stage-one ${id}" data-who="${id}"><b>${name}</b><small>${role}</small><div class="stage-item"></div><span class="stage-coins"></span></div>`).join("")}</div>
			<div class="stage-words" aria-live="polite"><div><h3></h3><p></p></div><code></code></div><div class="stage-buttons"><button class="button" data-way="-1">Back</button><span class="stage-dots">${scenes.map((_, index) => `<button data-at="${index}" aria-label="Step ${index + 1}"></button>`).join("")}</span><button class="button main" data-way="1">Next</button></div>`;
		const go = (next) => {
			const before = scenes[at][3];
			at = Math.min(Math.max(next, 0), scenes.length - 1);
			const [title, words, calls, state] = scenes[at];
			const place = (id) => $(`[data-who="${id}"]`, box);
			if (before.item !== state.item) fly("embercoupe", $(".stage-item img", place(before.item)), $(".stage-item", place(state.item)));
			for (const id of Object.keys(people)) {
				show($(".stage-item", place(id)), state.item === id ? `<img src="${picture("embercoupe")}" alt="Ember Coupe">` : "");
				const purse = $(".stage-coins", place(id));
				const change = at ? state[id] - scenes[at - 1][3][id] : 0;
				show(purse, `${coins(state[id])}${change ? `<em class="${change > 0 ? "good" : "bad"}">${change > 0 ? "+" : "−"}${number(Math.abs(change))}</em>` : ""}`);
			}
			$("h3", box).textContent = title;
			$("p", box).textContent = words;
			$("code", box).textContent = calls ? `Your adapter: ${calls}` : "";
			$("code", box).hidden = !calls;
			$('[data-way="-1"]', box).disabled = at === 0;
			$('[data-way="1"]', box).textContent = at === scenes.length - 1 ? "Again" : "Next";
			$$(".stage-dots button", box).forEach((dot, index) => dot.setAttribute("aria-current", index === at));
		};
		box.addEventListener("click", ({ target }) => {
			if (target.dataset.way) go(at === scenes.length - 1 && target.dataset.way === "1" ? 0 : at + Number(target.dataset.way));
			if (target.dataset.at) go(Number(target.dataset.at));
		});
		go(0);
	}

	// ------------------------------------------------------------------ an auction against two others
	function auction(box) {
		let bid, highest, ends, log, isOver, timer, answerAt, isLate = false;
		const start = 9800, buyNow = 13250, worth = { Leo: 12900, Zoe: 11900 };
		box.classList.add("auction");
		box.innerHTML = `<div class="auction-item">${card("ironclad900")}</div><div class="auction-side"><div class="auction-clock"><i></i><span></span></div><dl><div><dt>Highest bid</dt><dd class="auction-bid"></dd></div><div><dt>Who</dt><dd class="auction-who"></dd></div></dl><div class="buttons"><button class="button main" data-do="bid"></button><button class="button" data-do="again">Start again</button></div>
			<label class="tick"><input type="checkbox"> A late bid adds time</label></div><ol class="auction-log" aria-live="polite"></ol>`;
		const say = (text) => { log.unshift(text); log.length = Math.min(log.length, 6); };
		const begin = () => { bid = 0; highest = ""; ends = performance.now() + 30000; log = ["Mia sells her Ironclad 900. Start price 9,800."]; isOver = false; answerAt = performance.now() + 2500; tick(); clearInterval(timer); timer = setInterval(tick, 200); };
		const place = (who) => {
			const left = ends - performance.now();
			bid = lowestBid({ bid, start, buyNow });
			highest = who;
			say(`${who === "You" ? "You bid" : `${who} bids`} ${number(bid)}.`);
			if (bid >= buyNow) { isOver = true; say(`${who === "You" ? "You pay" : `${who} pays`} the Buy Now price and ${who === "You" ? "get" : "gets"} the bike at once.`); return; }
			if (isLate && left <= 10000) { ends += 10000; say("Less than 10 seconds were left, so everybody gets 10 seconds more."); }
			answerAt = performance.now() + between(1800, 5200);
		};
		const tick = () => {
			const time = performance.now();
			if (!isOver && time > ends) { isOver = true; say(highest ? `Time is up. ${highest === "You" ? "You get" : `${highest} gets`} the bike for ${number(bid)}.` : "Time is up. Nobody wanted it, so it goes back to Mia."); }
			if (!isOver && time > answerAt) {
				const next = lowestBid({ bid, start, buyNow });
				const others = Object.keys(worth).filter((name) => name !== highest && worth[name] >= next);
				if (others.length && highest !== "Leo" || others.length && Math.random() < 0.3) place(pick(others)); else answerAt = time + 2500;
			}
			const left = Math.max(ends - time, 0);
			$(".auction-clock i", box).style.width = `${isOver ? 0 : Math.min(left / 300, 100)}%`;
			$(".auction-clock", box).classList.toggle("late", left < 10000);
			show($(".auction-clock span", box), isOver ? "Ended" : timeText(left));
			show($(".auction-bid", box), bid ? coins(bid) : "none yet");
			show($(".auction-who", box), highest ? `<b class="${highest === "You" ? "good" : ""}">${highest}</b>` : "nobody");
			const button = $('[data-do="bid"]', box);
			button.disabled = isOver || highest === "You";
			show(button, isOver ? "Over" : highest === "You" ? "You have the highest bid" : `Bid ${number(lowestBid({ bid, start, buyNow }))}`);
			show($(".auction-log", box), log.map((line) => `<li>${line}</li>`).join(""));
			if (isOver) clearInterval(timer);
		};
		box.addEventListener("click", ({ target }) => {
			const name = target.closest("[data-do]")?.dataset.do;
			if (name === "bid") { if (!timer) begin(); place("You"); tick(); }
			if (name === "again") begin();
		});
		$("input", box).addEventListener("change", (event) => { isLate = event.target.checked; begin(); });
		// Until somebody sees it, it stands still.
		begin();
		clearInterval(timer);
		timer = 0;
		new IntersectionObserver(([{ isIntersecting }], observer) => { if (isIntersecting) { observer.disconnect(); if (!timer) begin(); } }, { threshold: 0.4 }).observe(box);
	}

	// ------------------------------------------------------------------ what a price means
	function prices(box) {
		box.classList.add("calc");
		box.innerHTML = `<div class="calc-in"><label>Price<input type="number" min="1" max="1000000" value="13250" data-name="price"></label><label>Pieces<input type="number" min="1" max="1000" value="1" data-name="pieces"></label><label>Tax in percent<input type="number" min="0" max="100" step="0.5" value="5" data-name="tax"></label><input type="range" min="0" max="1000" value="620" aria-label="Price"></div><dl class="calc-out"></dl>`;
		const field = (name) => $(`[data-name="${name}"]`, box);
		const slider = $('input[type="range"]', box);
		const draw = () => {
			const price = Math.min(Math.max(Math.floor(Number(field("price").value)) || 1, 1), 1e15);
			const pieces = Math.min(Math.max(Math.floor(Number(field("pieces").value)) || 1, 1), 1000);
			const points = Math.round(Math.min(Math.max(Number(field("tax").value) || 0, 0), 100) * 100);
			const fits = roundUp(price);
			const tax = taxOf(fits, points);
			show($("dl", box), [
				["Step here", number(stepAt(price)), "Prices around here are multiples of this number."],
				["Fitting price", number(fits), fits === price ? "Your price fits." : "The next higher price that fits. The screens only offer such prices."],
				["Next lowest bid", number(lowestBid({ bid: fits, start: 1 })), "If this is the highest bid now."],
				["Tax", number(tax), `Tax Basis Points = ${points}. It leaves the game.`],
				["The seller gets", number(fits - tax), pieces > 1 ? `${(fits / pieces).toLocaleString("en-US", { maximumFractionDigits: 2 })} coins for each piece, before the tax.` : "After the tax."],
			].map(([name, value, help]) => `<div><dt>${name}</dt><dd>${value}</dd><small>${help}</small></div>`).join(""));
		};
		slider.addEventListener("input", () => { field("price").value = roundUp(Math.round(10 ** (slider.value / 1000 * 5.7)) || 1); draw(); });
		box.addEventListener("input", (event) => { if (event.target !== slider) draw(); });
		draw();
	}

	// ------------------------------------------------------------------ a field that hides everything below it that does not fit
	function filter(box, given) {
		const example = given.textContent.trim() || "Type a part of a name, for example coins";
		box.classList.add("filter");
		box.innerHTML = `<label><svg class="icon"><use href="#i-search"/></svg><input type="search" placeholder="${escape(example)}" autocomplete="off" spellcheck="false"></label><small aria-live="polite"></small>`;
		// What can fit is a heading with everything below it, or one row of a table.
		const groups = [];
		let group, part;
		for (let next = box.nextElementSibling; next && !next.matches("nav"); next = next.nextElementSibling) {
			if (!group || next.matches("h2")) {
				groups.push(group = { head: undefined, others: [], tables: [], parts: [] });
				part = undefined;
			}
			if (next.matches("h2")) group.head = next;
			else if (next.matches("h3")) group.parts.push(part = [next]);
			else if (part && !next.matches("details")) part.push(next);
			else if (next.matches(".table")) {
				group.tables.push(next);
				group.parts.push(...$$("tbody tr", next).map((row) => [row]));
			} else group.others.push(next);
		}
		const read = (element) => {
			const copied = element.cloneNode(true);
			$$(".copy, .anchor", copied).forEach((one) => one.remove());
			return copied.textContent;
		};
		const texts = new Map(groups.flatMap(({ parts }) => parts).map((one) => [one, one.map(read).join(" ").toLowerCase()]));
		const field = $("input", box);
		field.addEventListener("input", () => {
			const words = field.value.toLowerCase().split(/\s+/).filter(Boolean);
			const isAsked = words.length > 0;
			let count = 0;
			for (const { head, others, tables, parts } of groups) {
				const fitting = parts.filter((one) => words.every((word) => texts.get(one).includes(word)));
				count += fitting.length;
				parts.forEach((one) => one.forEach((element) => { element.hidden = !fitting.includes(one); }));
				tables.forEach((table) => { table.hidden = isAsked && !$("tbody tr:not([hidden])", table); });
				others.forEach((element) => { element.hidden = isAsked; });
				if (head) head.hidden = isAsked && !fitting.length;
			}
			$("small", box).innerHTML = !isAsked ? "" : count ? `${count} of ${texts.size}` : '<button class="linklike">Search all pages</button>';
		});
		$("small", box).addEventListener("click", (event) => { if (event.target.closest("button")) openSearch(field.value); });
	}

	/** The address of a page. MakeDocs.ts checks that every page named this way exists. */
	const page = (name) => name.replace(/^(\w+)/, "$1.html");
	/** Settings to copy, in the colors of the other code samples. */
	const codebox = (file, text) => `<div class="codebox"><div class="file">${file}</div><button class="copy" aria-label="Copy"><svg class="icon"><use href="#i-copy"/></svg>Copy</button><pre><code>${text.split("\n").map((line) => escape(line)
		.replace(/^;.*$/, '<span class="c">$&</span>').replace(/^\[.*\]$/, '<span class="t">$&</span>').replace(/^\+?\w+(?==)/, '<span class="k">$&</span>')).join("\n")}</code></pre></div>`;
	const chips = (name, options, chosen) => `<div class="chips" role="radiogroup">${options.map(([id, words, help]) => `<button role="radio" aria-checked="${id === chosen}" data-do="${name} ${id}">${words}${help ? `<small>${help}</small>` : ""}</button>`).join("")}</div>`;

	// ------------------------------------------------------------------ what a game needs, after three questions
	function setup(box) {
		const questions = {
			who: ["Who plays together?", [["alone", "One person, alone"], ["host", "A player hosts", "and friends join"], ["servers", "My own servers", "each with its own market"], ["all", "My own servers", "with one market for all"]]],
			login: ["How do players log in?", [["none", "Not at all yet"], ["epic", "Epic Online Services"], ["steam", "Steam"], ["own", "With an account of mine"]]],
			code: ["How do you build your game?", [["blueprint", "Blueprint"], ["cpp", "C++"]]],
		};
		const answers = { who: "servers", login: "epic", code: "blueprint", ...JSON.parse(store.get("setup") ?? "{}") };
		box.classList.add("setup");
		box.innerHTML = '<div class="setup-ask"></div><div class="setup-plan" aria-live="polite"></div>';

		function plan({ who, login, code }) {
			const isAlone = who === "alone", isGlobal = who === "all", isCpp = code === "cpp";
			const steps = [[page("quickstart"), "See it run", "With the example inventory, it takes ten minutes and no code."]];
			const notes = [];
			if (isGlobal) {
				steps.push([page("globalmode"), "Start the backend", "A program that keeps the market, the coins and the items of all your servers."]);
				steps.push([isCpp ? page("nodes#player-market-backend-server") : page("recipes#in-global-mode"), "Give coins and items", "Your servers do that with the Player Market Backend Server: a welcome gift, or a reward for the winner."]);
			} else {
				steps.push([isCpp ? page("cpp#inventory") : page("inventory"), "Connect your inventory", `Eight functions in one ${isCpp ? "class" : "Blueprint"} of your game.`]);
			}
			if (isAlone) {
				steps.push([page("players#a-game-for-one"), "Give the player a name", "Get Player Id returns the same text every time. Nobody has to log in."]);
				steps.push([page("recipes#computer-players"), "Let computer players trade", "Alone, there would be nobody to buy and sell."]);
			} else if (login === "epic") {
				steps.push([page("epic"), "Set up the logins with Epic", isGlobal ? "The backend checks them. Your game servers need nothing from Epic." : "The server checks them, so nobody can trade as somebody else."]);
			} else if (login === "steam") {
				steps.push([page("steam"), "Set up the logins with Steam", isGlobal ? "The backend checks them." : "The server checks them, so nobody can trade as somebody else."]);
				if (who === "servers") steps.push([page("steam#a-session-for-a-dedicated-server"), "Connect your servers to Steam", "With a small class that creates a session."]);
				if (isGlobal) steps.push([page("steam#the-key-for-global-mode"), "Give the backend a key", "Steam only answers with a key that you make as the publisher."]);
			} else if (login === "own") {
				steps.push([page("players#accounts-of-your-own"), "Say who a player is", "Get Player Id returns the account that your server has checked."]);
			} else {
				notes.push("Without a login, the market works in the editor only. Choose one before you release the game: a change later gives every player a new ID.");
			}
			steps.push([page("items"), "Describe your items", "A picture, a rarity, and above all a price range that makes sense."]);
			steps.push([page("browse#make-the-filters-fit-your-game"), "Name your categories", "They become the filters of the tab Browse."]);
			steps.push([page("rules"), "Look at the rules", "Tax, times and amounts. The normal ones are a good start."]);
			steps.push([page("release"), "Go through the list", "Everything to check before your players come."]);
			if (who === "host") notes.push("The market lies on the computer of the player who hosts. It is open while they play, and they could change it. If that would hurt your game, choose one market for all.");
			if (isGlobal && login === "own") notes.push("Only a dedicated server of yours can tell the backend who a player is. A player who hosts cannot.");

			// In global mode, the adapter only says who a player is and who may trade.
			const adapter = isCpp ? "/Script/MyGame.MyInventory" : "/Game/MyGame/BP_MyInventory.BP_MyInventory_C";
			const game = ["[/Script/PlayerMarketCore.PMarketSettings]"];
			if (isGlobal) game.push("Mode=Global", 'BackendAddress="http://127.0.0.1:8080"');
			if (!isGlobal || login === "own") game.push(`InventoryAdapter=${adapter}`);
			if (isAlone) game.push("bOpenInSinglePlayer=True");
			else if (login === "epic") game.push("PlayerIds=EpicOnlineServices", ...(isGlobal ? [] : ["+EpicDeploymentIds=YourDeploymentId"]));
			else if (login === "steam") game.push("PlayerIds=Steam");
			const engine = isAlone ? "" : { epic: "[OnlineSubsystem]\nDefaultPlatformService=EOS", steam: "[OnlineSubsystem]\nDefaultPlatformService=Steam\n\n[OnlineSubsystemSteam]\nbEnabled=true\nSteamDevAppId=480\nbUseSteamNetworking=false" }[login];
			return { steps, notes, game: game.join("\n"), engine };
		}

		function draw() {
			const asked = Object.entries(questions).filter(([name]) => name !== "login" || answers.who !== "alone");
			show($(".setup-ask", box), asked.map(([name, [title, options]], index) => `<div class="ask"><b><i>${index + 1}</i>${title}</b>${chips(name, options, answers[name])}</div>`).join(""));
			const { steps, notes, game, engine } = plan(answers);
			show($(".setup-plan", box), `<h3>Your way</h3><ol class="setup-way">${steps.map(([address, title, words]) => `<li><a href="${address}"><b>${title}</b><small>${words}</small></a></li>`).join("")}</ol>${notes.map((words) => `<p class="setup-note"><svg class="icon"><use href="#i-warning"/></svg>${words}</p>`).join("")}
				<h3>Your settings</h3><p>The same as in <b>Edit > Project Settings > Plugins > Player Market</b>. Choose them there, or copy these lines while the editor is closed.</p>${codebox("Config/DefaultGame.ini", game)}${engine ? codebox("Config/DefaultEngine.ini", engine) : ""}`);
		}
		box.addEventListener("click", (event) => {
			const [name, value] = event.target.closest(".setup-ask [data-do]")?.dataset.do.split(" ") ?? [];
			if (!name) return;
			answers[name] = value;
			store.set("setup", JSON.stringify(answers));
			draw();
		});
		draw();
	}

	// ------------------------------------------------------------------ colors for a theme, with a market that wears them
	function theme(box) {
		const names = { Text: "Text", Muted: "Muted", Accent: "Accent", OnAccent: "On Accent", Positive: "Positive", Negative: "Negative", Info: "Info", Background: "Background", Panel: "Panel", Raised: "Raised", RaisedHover: "Raised Hover", Line: "Line", Shade: "Shade" };
		// The first two are the themes of the plugin.
		const looks = {
			Garage: { corners: "Round", radius: 10, colors: ["F3F5F7", "A3ADB9", "FFD447", "1A1500", "4ADE80", "FF7A7A", "6CC4FF", "0D1014", "14181E", "1F252D", "2C3540", "3A4450", "040507"] },
			"Sci-Fi": { corners: "Two Cut", radius: 14, colors: ["E6F7FF", "8FB8CB", "35E0FF", "00161D", "5CF2A4", "FF7A90", "B3A6FF", "050B14", "0A1826", "10283A", "173D55", "2A5A75", "02060C"] },
			Forest: { corners: "Round", radius: 4, base: ["F1F7EC", "A8E05F", "0B140E", "132019"] },
			Sunset: { corners: "Round", radius: 18, base: ["FFF2EA", "FF8A5C", "180D14", "26161F"] },
			Royal: { corners: "Cut", radius: 10, base: ["F6F1FF", "E8B84B", "120A1F", "1D1230"] },
		};
		const read = (hex) => [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16));
		const write = (parts) => parts.map((part) => Math.round(part).toString(16).padStart(2, "0")).join("").toUpperCase();
		const mix = (from, to, part) => { const a = read(from), b = read(to); return write(a.map((value, index) => value + (b[index] - value) * part)); };
		const linear = (value) => value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4;
		const light = (hex) => { const [r, g, b] = read(hex).map(linear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
		const contrast = (a, b) => { const [low, high] = [light(a), light(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };
		/** Four colors decide, and the others follow from them. */
		const complete = ([text, accent, back, panel]) => {
			const isLight = light(panel) > 0.4;
			const dark = mix(accent, "000000", 0.88);
			return [text, mix(text, panel, 0.36), accent, contrast(dark, accent) > contrast("FFFFFF", accent) ? dark : "FFFFFF", ...(isLight ? ["12733A", "C22D2D", "0A64A8"] : ["4ADE80", "FF7A7A", "6CC4FF"]), back, panel, mix(panel, text, 0.055), mix(panel, text, 0.115), mix(panel, text, 0.2), mix(back, "000000", 0.65)];
		};
		const keys = Object.keys(names);
		const pickers = [["Text", "Texts and numbers"], ["Accent", "Buttons and what is chosen"], ["Background", "Behind everything"], ["Panel", "The large boxes"]];
		const look = { name: "", corners: "Round", radius: 10, colors: [] };
		const wear = (name) => { const { corners, radius, colors, base } = looks[name]; Object.assign(look, { name, corners, radius, colors: colors ? [...colors] : complete(base) }); };
		const color = (key) => look.colors[keys.indexOf(key)];
		const forUnreal = () => `(${keys.map((key) => { const [r, g, b] = read(color(key)).map((value) => linear(value).toFixed(6)); return `(${key}, (R=${r},G=${g},B=${b},A=${({ Panel: 0.94, Shade: 0.78 }[key] ?? 1).toFixed(6)}))`; }).join(",")})`;

		box.classList.add("paint");
		box.innerHTML = `<div class="paint-in"><div class="paint-looks"></div><div class="paint-picks">${pickers.map(([key, help]) => `<label><input type="color" data-color="${key}"><span><b>${key}</b><small>${help}</small></span></label>`).join("")}</div><div class="paint-corners"></div><label class="paint-radius"><span>Corner Radius</span><input type="range" min="0" max="24" step="1"><b></b></label></div>
			<div class="paint-show" aria-hidden="true"><div class="p-top"><b>MARKET</b><span class="on">Browse</span><span>Sell</span><span>Inbox</span><em>${coins(90500)}</em></div><div class="p-body"><div>${["ironclad900", "dustrunner250", "racehelmet"].map((item, index) => `<div class="p-box p-row${index === 1 ? " on" : ""}"><img src="${picture(item, true)}" alt=""><span><b>${goods[item][0]}</b><small>${goods[item][3]} · ${goods[item][4]}</small></span><b>${number(goods[item][5])}</b></div>`).join("")}
			<div class="p-box p-row"><span><b class="p-good">You have the highest bid.</b><small class="p-bad">Outbid</small></span><b class="p-info">Watching</b></div></div><div class="p-box p-panel"><img src="${picture("dustrunner250")}" alt=""><b>Dustrunner 250</b><small>Bike · 39 hp</small><div class="p-box p-main">Place bid</div><div class="p-box p-second">Buy now for 3,900</div></div></div></div>
			<div class="paint-out"><p class="paint-check"></p><div class="paint-list"></div><div class="buttons"><button class="button main" data-do="copy">Copy all colors</button></div></div>`;
		const range = $(".paint-radius input", box);

		function draw() {
			show($(".paint-looks", box), chips("look", Object.keys(looks).map((name) => [name, name]), look.name));
			show($(".paint-corners", box), chips("corners", ["Round", "Cut", "Two Cut"].map((name) => [name, name]), look.corners));
			$$("[data-color]", box).forEach((input) => { input.value = `#${color(input.dataset.color)}`; });
			range.value = look.radius;
			$(".paint-radius b", box).textContent = look.radius;
			const scene = $(".paint-show", box);
			keys.forEach((key) => scene.style.setProperty(`--p-${key.toLowerCase()}`, `#${color(key)}`));
			const cut = "calc(100% - var(--p-size))", size = "var(--p-size)";
			scene.style.setProperty("--p-size", `${look.radius}px`);
			scene.style.setProperty("--p-round", look.corners === "Round" ? size : "0px");
			scene.style.setProperty("--p-shape", { Round: "none", Cut: `polygon(${size} 0, ${cut} 0, 100% ${size}, 100% ${cut}, ${cut} 100%, ${size} 100%, 0 ${cut}, 0 ${size})`, "Two Cut": `polygon(0 0, ${cut} 0, 100% ${size}, 100% 100%, ${size} 100%, 0 ${cut})` }[look.corners]);
			show($(".paint-list", box), keys.map((key) => `<div><i style="background:#${color(key)}"></i><span>${names[key]}</span><code>${color(key)}</code></div>`).join(""));
			const weak = [["Text", "Panel", 7], ["Muted", "Raised", 4.5], ["OnAccent", "Accent", 4.5], ["Accent", "Panel", 3]].filter(([a, b, least]) => contrast(color(a), color(b)) < least);
			const check = $(".paint-check", box);
			check.classList.toggle("weak", weak.length > 0);
			check.innerHTML = weak.length ? `Hard to see: ${weak.map(([a, b]) => `<b>${names[a]}</b> on <b>${names[b]}</b>`).join(", ")}. Make one of them lighter or darker.` : light(color("Panel")) > 0.4 ? "Easy to read. For a light market, also choose a light <b>Item Backdrop</b> in the theme: the name of the item stands on it." : "Easy to read, also for players who sit far away.";
		}
		box.addEventListener("click", async (event) => {
			const [name, ...rest] = event.target.closest("[data-do]")?.dataset.do.split(" ") ?? [];
			if (name === "look") wear(rest.join(" "));
			if (name === "corners") look.corners = rest.join(" ");
			if (name === "copy") copy(forUnreal(), "All 13 colors are copied. Now paste them in Unreal.");
			if (name) draw();
		});
		box.addEventListener("input", ({ target }) => {
			if (target.dataset.color) {
				look.name = "";
				look.colors[keys.indexOf(target.dataset.color)] = target.value.slice(1).toUpperCase();
				look.colors = complete(pickers.map(([key]) => color(key)));
			}
			if (target === range) look.radius = Number(range.value);
			draw();
		});
		wear("Garage");
		draw();
	}

	// ------------------------------------------------------------------ what is wrong, after a line of the log or a few words
	function problems(box, given) {
		const split = (text) => text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];
		/** All groups of three words that follow each other. */
		const threes = (list) => list.slice(2).map((_, index) => list.slice(index, index + 3).join(" "));
		/** The words of a message, with a cut where it names something that is different each time. */
		const pieces = (text) => text.split("…").flatMap((piece) => threes(split(piece)));
		/** All words of a short message are there, in this order. */
		const isIn = (message, asked) => { let at = -1; return message.every((word) => (at = asked.indexOf(word, at + 1)) >= 0); };
		const all = $$(".problem").map((part) => ({
			part,
			title: $("summary", part).innerHTML,
			strong: new Set(ask(`${$("summary", part).textContent} ${part.dataset.words ?? ""}`)),
			weak: new Set(ask(part.innerHTML.replace(/<[^>]+>|&\w+;/g, " "))),
			said: $$(".said", part).map((line) => ({ message: pieces(line.textContent), short: split(line.textContent) })),
		}));
		box.classList.add("problems");
		box.innerHTML = `<label><svg class="icon"><use href="#i-search"/></svg><span class="unseen">What is wrong?</span><input type="search" placeholder="Paste a line of the log, or say what happens" autocomplete="off" spellcheck="false"></label>
			<div class="chips">${$$("a", given).map((link) => `<button data-do="${link.hash.slice(1)}">${link.innerHTML}</button>`).join("")}</div><div class="problems-found" aria-live="polite"></div>`;
		const field = $("input", box);

		/** How well a problem fits, from 0 to 1. More than 1 means that this is the message. */
		function rate({ strong, weak, said }, asked, parts, words, weights) {
			const exact = Math.max(0, ...said.map(({ message, short }) => {
				if (!message.length) return isIn(short, asked) ? 0.61 : 0;
				const count = message.filter((three) => parts.has(three)).length;
				// Somebody may paste only a part of the line. Of two messages that fit, the longer one is meant.
				return count < 1 ? 0 : Math.max(count / message.length, parts.size > 2 ? 0.95 * count / parts.size : 0) + count / 1000;
			}));
			if (exact > 0.6) return 1 + exact;
			let points = 0, most = 0;
			words.forEach((word, index) => {
				most += weights[index];
				points += weights[index] * (strong.has(word) ? 1 : weak.has(word) ? 0.5 : 0);
			});
			return points / most;
		}

		function find() {
			$(".problems-also", box)?.remove();
			const line = field.value.replace(/^\s*(\[[\d.:-]+\])?\s*(\[\s*\d+\])?\s*(Log\w+:\s*)?((Display|Warning|Error):\s*)?/i, "");
			const asked = split(line), parts = new Set(threes(asked)), words = ask(line);
			if (!words.length) return show($(".problems-found", box), "");
			// A word that only a few problems have says more than one that all of them have.
			const weights = words.map((word) => {
				const count = all.filter(({ strong, weak }) => strong.has(word) || weak.has(word)).length;
				return count ? Math.log((all.length + 1) / count) : 2;
			});
			const found = all.map((one) => [rate(one, asked, parts, words, weights), one]).sort((a, b) => b[0] - a[0]).filter(([points], index, [[best]]) => points > 0.55 && points > best * 0.62);
			open(found.slice(0, 5).map(([, one]) => one), found[0]?.[0] > 1);
			if (!(found[0]?.[0] > 1)) alsoOn(field.value);
		}

		/** Many questions are answered on another page. */
		async function alsoOn(asked) {
			const links = await findPages(asked, 3);
			if (field.value === asked && links.length) $(".problems-found", box).append(make(`<p class="problems-more problems-also">On other pages: ${links.join(" · ")}</p>`));
		}

		function open([first, ...others], isExact) {
			const place = $(".problems-found", box);
			if (!first) return show(place, `<p>Nothing in this list fits. <button class="linklike" data-do="search">Search all pages</button>, or <a href="${page("support")}">write to us</a>.</p>`);
			show(place, `<section><small>${isExact ? "This is the message" : "This fits best"}</small><h3>${first.title}</h3></section>${others.length ? `<p class="problems-more">Or is it this? ${others.map(({ part, title }) => `<button class="linklike" data-do="${part.id}">${title}</button>`).join(" · ")}</p>` : ""}`);
			const answer = $(".inside", first.part).cloneNode(true);
			$$("[id]", answer).forEach((one) => one.removeAttribute("id"));
			// Of a table with reasons, the one that was in the line stands out.
			const parts = new Set(threes(split(field.value)));
			$$("tbody tr", answer).forEach((row) => {
				const reasons = $("td", row).textContent.split(/", "|" or "/).map(pieces);
				row.classList.toggle("this", reasons.some((reason) => reason.length && reason.filter((three) => parts.has(three)).length / reason.length > 0.7));
			});
			$("section", place).append(answer);
		}

		field.addEventListener("input", find);
		box.addEventListener("click", ({ target }) => {
			const id = target.closest("[data-do]")?.dataset.do;
			if (id === "search") return openSearch(field.value);
			const one = all.find(({ part }) => part.id === id);
			if (!one) return;
			field.value = "";
			open([one], false);
		});
	}

	// ------------------------------------------------------------------ what we need to know to help, without any secrets in it
	function report(box, given) {
		const [engines, version] = $$("li", given).map((line) => line.textContent.match(/\d+(?:\.\d+)+/g) ?? []);
		const product = $(".brand span").textContent;
		const lists = {
			engine: ["Unreal Engine", [...engines, "Another version"]],
			where: ["Where does it happen?", ["In the editor", "In a finished game", "On a dedicated server", "In the backend"]],
			mode: ["Mode", ["Server mode", "Global mode", "I do not know"]],
			logins: ["Logins", ["None yet", "Epic Online Services", "Steam", "My own"]],
		};
		// What nobody else may read, and what is written instead.
		const secrets = [
			[/\b(pmk_[0-9a-f]{8})_[\w-]{20,}/gi, "$1_[removed]", "a server key"],
			[/(postgres(?:ql)?:\/\/)[^\s"']+/gi, "$1[removed]", "the address of your database"],
			[/((?:Client_?Secret|Client_?Encryption_?Key|WEB_?API_?KEY|PASSWORD|MARKET_KEY)["']?\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s,)]+)/gi, "$1[removed]", "a secret"],
			[/\beyJ[\w-]+\.[\w-]+(\.[\w-]*)?/g, "[login removed]", "a login"],
			[/\b(Bearer\s+)[\w.-]{20,}/gi, "$1[removed]", "a login"],
			[/([A-Z]:[\\/]+Users[\\/]+|\/home\/|\/Users\/)(?:[^\\/\s"':]+(?: [^\\/\s"':]+){1,3}(?=[\\/])|[^\\/\s"':]+)/gi, "$1[you]", "the name of your computer account"],
			[/\b7656\d{9}(\d{4})\b/g, "[Steam ID …$1]", "a Steam ID"],
			[/\b0002[0-9a-f]{24}([0-9a-f]{4})\b/gi, "[Epic ID …$1]", "an Epic ID"],
			[/\b[0-9a-f]{28}([0-9a-f]{4})\b/gi, "[ID …$1]", "the first part of long IDs"],
			[/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[e-mail]", "an e-mail address"],
			[/\b(?!127\.0\.0\.1\b|0\.0\.0\.0\b)(?:\d{1,3}\.){3}\d{1,3}\b/g, "[IP address]", "an IP address"],
			[/(?<![\w:])(?=[\da-f:]*[\da-f])(?:(?:[\da-f]{1,4}:){5,7}[\da-f]{1,4}|(?:[\da-f]{1,4}(?::[\da-f]{1,4})*)?::(?:[\da-f]{1,4}(?::[\da-f]{1,4})*)?)(?![\w:])/gi, "[IP address]", "an IP address"],
		];
		box.classList.add("report");
		box.innerHTML = `<div class="report-in">${Object.entries(lists).map(([name, [title, options]]) => `<label>${title}<select data-name="${name}">${options.map((option) => `<option>${option}</option>`).join("")}</select></label>`).join("")}
			<label class="whole">What did you do, and what happened?<textarea data-name="story" rows="4" placeholder="I pressed Put up for sale, and nothing happened."></textarea></label>
			<label class="whole">Lines of the log<textarea data-name="log" rows="4" spellcheck="false" placeholder="Paste a few lines, or the whole log. Only what matters is taken."></textarea></label></div>
			<div class="report-out"><b>Your report</b><pre></pre><small></small><button class="button main">Copy the report</button></div>`;
		const read = (name) => $(`[data-name="${name}"]`, box).value.trim();

		function write() {
			const removed = new Set();
			const clean = (text) => secrets.reduce((result, [pattern, instead, name]) => result.replace(pattern, (...found) => { removed.add(name); return instead.replace("$1", () => found[1]); }), text);
			const lines = read("log").split(/\r?\n/);
			// Of a whole log, only the lines about the market, its logins and mistakes.
			const useful = lines.length > 25 ? lines.filter((line) => /LogPlayerMarket|LogOnline|LogEOS|LogSteam|Error:|Fatal|Ensure/i.test(line)).slice(-60) : lines;
			const story = clean(read("story")), log = clean(useful.join("\n"));
			$("pre", box).textContent = [`${product} ${version[0] ?? ""}, Unreal Engine ${read("engine")}`, `${read("where")}. ${read("mode")}. Logins: ${read("logins")}.`, "", "What happened:", story || "…", ...(log ? ["", "Log:", log] : [])].join("\n");
			const notes = [];
			if (useful.length < lines.length) notes.push(`${useful.length} of ${lines.length} lines of the log are in it.`);
			if (removed.size) notes.push(`Taken out: ${[...removed].join(", ")}.`);
			$("small", box).textContent = notes.join(" ") || "Nothing is sent. You copy the text, and send it yourself.";
		}
		box.addEventListener("input", write);
		$("button", box).addEventListener("click", () => copy($("pre", box).textContent, "The report is copied. Now paste it into your message."));
		write();
	}

	const plays = { market, trade, auction, prices, filter, setup, theme, problems, report };
	$$("[data-play]").forEach((box) => {
		// Some of them take their words from the page.
		const given = make(`<div>${box.innerHTML}</div>`);
		box.innerHTML = "";
		plays[box.dataset.play](box, given);
	});
})();
