/* The skate shops the app lists itself (the owner, 2026-12-09). Each was entered by hand from what the shop says about
   itself on its own site, after reading that site's terms of use; never copied from a list of shops. Checked on the
   date given; what each one does can change, so every card links to the shop's own site for its hours and prices.
   A skate tech without a shop of their own is listed by the rink where they take skates, never by an address.

   Each: id ("l-" and a short name), name, rink (the rink it's inside, or the one nearest), atRink, services, site,
   and for a shop of its own its town and where it is (lat, lng) for measuring from your rinks.

   "checked" is the day its own pages and terms were read; "terms" is its terms page, or "none" when it links none.
   Only services the shop's own page says it does for figure skates are listed; the rest is left for its site to say.
   Some of these sites forbid automated reading in their terms (the Kraken rink's does), so the app only ever links to
   them, for a skater to open; nothing in the app fetches them. */

export const SHOPS = [
  /* Its pro shop page lists figure skate drop-off sharpening. Heat moulding there is for hockey skates, so it's left out. */
  { id: "l-kent-pro-shop", name: "Kent Valley pro shop", rink: "kent", atRink: true, services: ["sharpening"],
    site: "https://kentvalleyicecentre.net/pro-shop/", checked: "2026-12-09", terms: "none" },
  /* The rink says it sharpens figure and hockey skates; it has no named shop. Not quick enough to count as while you skate. */
  { id: "l-kraken-sharpening", name: "Kraken Iceplex sharpening", rink: "kraken", atRink: true, services: ["sharpening"],
    site: "https://www.krakencommunityiceplex.com/skating/public-skating/", checked: "2026-12-09",
    terms: "https://www.krakencommunityiceplex.com/terms-of-use-privacy-payment-cancelation-policy/terms-of-use/" },
  /* The arena's own home page links its pro shop to Breakaway, and Breakaway says it sharpens hockey and figure skates. */
  { id: "l-breakaway", name: "Breakaway Hockey Company", rink: "olympicview", atRink: true, services: ["sharpening"],
    site: "https://breakawayhockeycompany.com/contact.html", checked: "2026-12-09", terms: "none" },
  /* Its own page: hockey and figure skates sharpened while you wait. Its skate baking doesn't say figure boots, so it's
     left out. It is in Lynnwood, so it's listed near Lynnwood Ice Center; with no place of its own given, it's measured
     from that rink. */
  { id: "l-play-it-again-lynnwood", name: "Play It Again Sports Lynnwood", rink: "lynnwood", atRink: false, services: ["sharpening"],
    site: "https://playitagainsports.com/locations/lynnwood-wa/Services", city: "Lynnwood", checked: "2026-12-09",
    terms: "https://playitagainsports.com/conditions-of-use/" },
];
