/* What Home, Ice, Practice, Messages, Programs, Music and the skill cards are about to show, worked out from what this browser keeps and said to the styles before the page is
   first drawn, so each part's place is held and nothing jumps when it's filled in (sweep 3, 2026-12-23: Home moved by 0.8
   of a phone's screen at every visit). Names go in <html data-room="...">; css/home.css, css/app.css and css/messages.css hold the room, and
   home.js or practice/room.js takes each name off again once that part is drawn, or turns out not to be shown.

   A plain script, not a module, so it runs first. It only reads; a wrong guess moves the page, as before, and no more. The
   rules it follows are frame/cloud.js's (signed in) and firstday/model.js's (what's left of the setup); tests/sweep3-ice.test.js checks them against each other. */
(function () {
  var read = function (key) {
    try {
      return JSON.parse(localStorage.getItem("skatelodge." + key + ".v1") || "null");
    } catch (e) {
      return null;
    }
  };
  var list = function (v) {
    return Array.isArray(v) ? v : [];
  };
  var room = [];
  try {
    var signedIn = Object.keys(localStorage).some(function (key) {
      if (!/^sb-[a-z0-9]+-auth-token$/.test(key)) return false;
      try {
        var s = JSON.parse(localStorage.getItem(key));
        var part = s.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        return Boolean(s.user.id) && JSON.parse(atob(part)).aal === "aal2";
      } catch (e) {
        return false;
      }
    });
    var log = read("practice") || {}, skates = read("skates") || {}, first = read("firstday") || {};
    var plan = list(log.plan && log.plan.items).length, pairs = list(skates.pairs);
    var done = [list(read("myice")).length > 0, pairs.length > 0, plan > 0 || list(log.sessions).length > 0].filter(Boolean).length;
    if (signedIn) room.push("in", "bell", "level", "msgs", "club", "friends");
    else room.push(first.seen === true || done ? "join" : "first");
    if (signedIn && read("chal")) room.push("chal");
    if (signedIn && read("homeseat")) room.push("seat");
    if (signedIn && read("homeseat") === 2) room.push("run");
    if (signedIn && read("homecal")) room.push("cal");
    if (first.seen === true && first.notNow !== true && done < 3) room.push("left");
    if (plan || !(first.seen === true && first.notNow !== true && done < 3)) room.push("plan");
    if (!signedIn && done) room.push("phone");
    if (localStorage.getItem("skatelodge.iceview.v1") === "all") room.push("all");
    if (list((read("programs") || {}).programs).length) room.push("progs");
    /* /skill with no skill in its address is the list of them all: the stage isn't shown first, then taken away. */
    if (typeof location === "object" && location.pathname === "/skill" && !/[#&]id=/.test(location.hash)) room.push("cards");
    /* No friends to show in this tab a moment ago: no room is held for them (home/pond.js). */
    if (sessionStorage.getItem("skatelodge.side.v2") && JSON.parse(sessionStorage.getItem("skatelodge.side.v2")).friends === false) room = room.filter(function (x) { return x !== "friends"; });
  } catch (e) {
    /* no storage: signed out, with nothing kept */
  }
  document.documentElement.setAttribute("data-room", room.join(" "));
  /* Which top this skater picked: your pond, or the night rink (home/hero.js, the little switch). */
  try {
    if (localStorage.getItem("skatelodge.hometop.v1") === "rink") document.documentElement.setAttribute("data-top", "rink");
  } catch (e) {
    /* your pond */
  }
})();
