/* The skate shops the app lists itself (the owner, 2026-12-09). Each was entered by hand from what the shop says about
   itself, on its own site or read there by the owner; never copied from a list of shops. What each one does can change,
   so every card links to the shop's own site. A skate tech without a shop of their own is listed by the rink where they
   take skates, never by an address.

   Each: id ("l-" and a short name), name, rink (the rink it's inside, or the one nearest), atRink, services, site,
   and for a shop of its own its town, its address (only Directions uses it; the card doesn't print it) and where it is
   (lat, lng) for measuring from your rinks.

   "checked" is the day its details were read; "terms" is its site's terms page, or "none" when it links none.
   "phone", "email" and "person" (who to ask for) are what the shop gives out itself (the owner, 2026-12-24); one it
   doesn't publish, or hides from robots, is left out.
   "sharpen" is what a figure skate costs to sharpen and how long it takes: up to two prices in dollars, a time, and one
   short line. "all" is its whole price list, as [what, dollars], or [what, dollars, "more"] for what's added on top.
   "book" means its site is where you book. "cert" is a certification, only when whoever gives it says so on its own site
   (CERTS in logic.js). Skates U.S.'s dealer page was filtered by Shaping Certified on 2026-12-24: of these, ICELINK
   and Northwest Skates. "texts" means it asks for a text, not a call. "far" means no rink on our list is near it.
   Some of these sites forbid automated reading in their terms (the Kraken rink's does) or refuse it (Pierce County's), so
   the app only ever links to them, for a skater to open; nothing in the app fetches them. */

export const SHOPS = [
  /* Its pro shop page lists figure skate drop-off sharpening. Heat moulding there is for hockey skates, so it's left out. */
  { id: "l-kent-pro-shop", name: "Kent Valley pro shop", rink: "kent", atRink: true, services: ["sharpening"],
    site: "https://kentvalleyicecentre.net/pro-shop/", checked: "2026-12-24", terms: "none",
    phone: "253-850-2400", email: "info@kentvalleyicecentre.net",
    sharpen: { prices: [[14.5, "drop off"], [18.5, "same day, if there's room"]], more: "Before tax." },
    all: [["Figure skates", 14.5], ["Hockey skates", 12.69], ["Same day, if there's room", 4, "more"], ["New skates", 5, "more"], ["Rust or bad nicks", 5, "more"]] },
  /* The rink says it sharpens figure and hockey skates; it has no named shop. Not quick enough to count as while you skate.
     Prices and times as the owner read them on its site, 2026-12-24. */
  { id: "l-kraken-sharpening", name: "Kraken Iceplex sharpening", rink: "kraken", atRink: true, services: ["sharpening"],
    site: "https://www.krakencommunityiceplex.com/skating/public-skating/", checked: "2026-12-24",
    terms: "https://www.krakencommunityiceplex.com/terms-of-use-privacy-payment-cancelation-policy/terms-of-use/",
    phone: "206-279-7770", email: "KrakenCommunityIceplex@seattlekrakenhockey.com",
    sharpen: { prices: [[14.93, "figure skates"]], time: ["30 to 60 min", "up to a day when busy"], more: "Before tax." },
    all: [["Figure skates", 14.93], ["New figure skates, never sharpened", 17.19], ["Hockey skates", 13.12], ["New hockey skates, never sharpened", 15.38]] },
  /* Pierce County's own shop inside the rink. Its page as the owner read it, 2026-12-24. */
  { id: "l-sprinker-sharpening", name: "Sprinker skate sharpening", rink: "sprinker", atRink: true, services: ["sharpening", "heat_moulding"],
    site: "https://www.piercecountywa.gov/8699/Skate-Sharpening-Service", checked: "2026-12-24", terms: "none",
    phone: "253-798-4000",
    sharpen: { prices: [[13.62, "figure skates"]], time: ["8 am", "the next day"], more: "Tuesday, Wednesday and Friday, by appointment. Drop off by 10 am: only your skates, no bag or guards." },
    all: [["Figure skates", 13.62], ["Hockey skates", 10.9], ["Cross grind, for rust and uneven edges", 4.54], ["Boot baking, then call to book (option 2)", 22.71], ["Boot stretching", 22.71], ["Boot punches", 9.08],
      ["Copper rivets", 2.72], ["Steel rivets", 1.82], ["Boot eyelets, each", 1.82], ["Tower replacement, you bring the tower", 36.33]] },
  /* The owner asked for it by name, with its address and phone; what it does and costs is from its own booking page. Where
     it is was worked out from the street numbers, so it's right to about a quarter mile. */
  { id: "l-icelink", name: "ICELINK", rink: "lynnwood", atRink: false, services: ["sharpening", "fitting", "blade_mounting"],
    site: "https://icelink.as.me/schedule/72def04b", book: true, city: "Lynnwood", address: "3811 180th Pl SW, Lynnwood, WA 98037", lat: 47.835, lng: -122.285,
    checked: "2026-12-24", terms: "none", phone: "425-478-8319", cert: "shaping",
    sharpen: { prices: [[30, "sharpening"]], time: ["30 min", "by appointment"] },
    all: [["Sharpening", 30], ["Punching or stretching", 30], ["Blade mounting", 30], ["Boot fitting, goes toward new boots", 50], ["Custom insoles, with a gait check", 350]] },
  /* The arena's own home page links its pro shop to Breakaway, and Breakaway says it sharpens hockey and figure skates.
     Its site hides its email from robots, so it's left out. */
  { id: "l-breakaway", name: "Breakaway Hockey Company", rink: "olympicview", atRink: true, services: ["sharpening"],
    site: "https://breakawayhockeycompany.com/contact.html", checked: "2026-12-24", terms: "none", phone: "509-952-5744" },
  /* Its own page: hockey and figure skates sharpened while you wait. Its skate baking doesn't say figure boots, so it's
     left out. It is in Lynnwood, so it's listed near Lynnwood Ice Center; with no place of its own given, it's measured
     from that rink. */
  { id: "l-play-it-again-lynnwood", name: "Play It Again Sports Lynnwood", rink: "lynnwood", atRink: false, services: ["sharpening"],
    site: "https://playitagainsports.com/locations/lynnwood-wa/Services", city: "Lynnwood", checked: "2026-12-09",
    terms: "https://playitagainsports.com/conditions-of-use/", phone: "425-670-1184", email: "piaslynn@live.com",
    sharpen: { prices: [], time: ["Right away", "while you wait"] } },
  /* The owner asked for it, with who to ask for and the number. The rest is from its own site. That site gives no street
     address and asks for a text first, so none is kept here, and Directions looks it up by name. No rink on our list is
     anywhere near Spokane: the one given is the nearest by road, and the card doesn't name it ("far"). */
  { id: "l-northwest-skates", name: "Northwest Skates", rink: "snoking-snoqualmie", atRink: false, far: true, services: ["sharpening"],
    site: "https://nwskates.com/sharpening/", city: "Spokane", lat: 47.73, lng: -117.3, checked: "2026-12-24", terms: "none",
    phone: "208-660-0440", texts: true, person: "Spencer Morley", cert: "shaping",
    sharpen: { prices: [[15, "figure skates"]], time: ["Right away", "if you arrange it"], more: "Evenings and weekends, by appointment. Text first." },
    all: [["Figure skates", 15], ["Shop time, an hour at least", 40]] },
  /* The owner asked for it, with its address, phone and names. What it does and how long it takes is from its own site, which
     gives no prices, phone or address. Where it is was worked out from the street numbers. */
  { id: "l-highland", name: "Highland Skate Shop", rink: "olympicview", atRink: false, services: ["sharpening", "fitting", "heat_moulding", "blade_mounting"],
    site: "https://highlandskateshop.com/services", city: "Shoreline", address: "20109 Aurora Ave N, Suite 301, Shoreline, WA 98133", lat: 47.775, lng: -122.346,
    checked: "2026-12-24", terms: "none", phone: "206-546-2431", person: "Rick or Diana Stephens",
    sharpen: { prices: [], time: ["15 min", "by appointment"], more: "Ask for a time on their site. Some work means leaving your skates overnight." } },
];
