// @ts-nocheck
/* Ported unchanged from the approved Muse component (THE MAIN WALL, 26.12): data, matrix and the SVG elevation.
   The developer picker and DOM code are left out: the treatment is set by the studio, never by the customer. */
"use strict";

/* ---------------- data ---------------- */

var GAP_CM = 10;              // between outer edges, horizontal and vertical
var OUTER_DELTA_CM = 2;       // ILLUSTRATION ONLY: outer = nominal + 2 cm
var PAINT_LINE_CM = 120;      // W01-W03 lower perimeter paint height

var TREATMENTS = {
  W01: { name: "צביעה היקפית תחתונה",
         spec: "צביעה בגובה 120 ס״מ מהרצפה בכל ארבעת קירות החדר; מעל קו הצבע הקיר נשאר בהיר. הצביעה התחתונה יוצרת בסיס עיצובי אחיד ומחברת בין אזורי החדר.",
         kind: "lower", paintLineCm: PAINT_LINE_CM, perimeter: true },
  W02: { name: "צביעה תחתונה ומדבקות",
         spec: "צביעה היקפית בגובה 120 ס״מ מהרצפה, ומדבקות מעל קו הצבע בלבד, לפי הקומפוזיציה שנבחרה בחבילה. המדבקות מוסיפות אופי מעל קו הצבע, בלי להעמיס על הקיר.",
         kind: "lower-stickers", paintLineCm: PAINT_LINE_CM, perimeter: true },
  W03: { name: "צביעה תחתונה וטפט",
         spec: "צביעה היקפית בגובה 120 ס״מ מהרצפה, וטפט היקפי מעל קו הצבע מכל הצדדים. טפט עדין מעל בסיס הצבע מחבר בין המרקם לגוון.",
         kind: "lower-wallpaper", paintLineCm: PAINT_LINE_CM, perimeter: true },
  W04: { name: "צביעה בשני שלישים",
         spec: "קיר מרכזי אחד בצבע מהרצפה עד שני שלישים מגובה הקיר; החלק העליון נשאר בהיר. הגוון עוטף את רוב הקיר והחלק העליון נשאר בהיר.",
         kind: "two-thirds", paintFraction: 2 / 3 },
  W05: { name: "קיר מרכזי צבוע",
         spec: "קיר אחד צבוע במלואו, מהרצפה עד התקרה; יתר הקירות נשארים לפי החבילה. צבע על קיר אחד יוצר מוקד ברור לחדר.",
         kind: "full" },
  W06: { name: "צביעה מלאה של החדר",
         spec: "כל ארבעת הקירות צבועים באותו גוון, מהרצפה עד התקרה; התקרה ללא שינוי. גוון רציף בכל הקירות יוצר מעטפת אחידה.",
         kind: "full-all", perimeter: true },
  W07: { name: "Open Box",
         spec: "הקיר המרכזי צבוע במלואו, והצבע ממשיך מטר אחד בכל קיר סמוך ומטר אחד בתקרה, באותו גוון. הצבע ממשיך מעבר לקיר המרכזי ויוצר מעטפת מוגדרת.",
         kind: "open-box", sideReturnCm: 100, ceilingReturnCm: 100 },
  W08: { name: "קיר טפט וקירות משלימים",
         spec: "טפט מלא בקיר המרכזי, מהרצפה עד התקרה, וצבע משלים בשלושת הקירות האחרים. הטפט יוצר מוקד; הגוון המשלים מחבר אליו את יתר החדר.",
         kind: "wallpaper-full", perimeter: true }
};

/* Composition families. No 3+2 five-piece layout exists.
   CC1/CC2 are the regular collages. A "small collage" is not a
   separate layout to invent or shrink arbitrarily: it is only a
   studio-approved variant whose verified dimensions fit the free
   segment (and, on W01-W03, the area above the 120 cm paint line). */
var COMPOSITIONS = {
  C02: { name: "זוג תמונות אנכיות", category: "pair", bottomCm: 140,
         sizes: [[30, 40], [40, 50], [50, 70]], defaultSize: [40, 50] },
  C03: { name: "שלישיית תמונות אנכיות", category: "trio", bottomCm: 140,
         sizes: [[30, 40], [40, 50]], defaultSize: [40, 50] },
  C06: { name: "שש תמונות אנכיות — 3×2", category: "six", bottomCm: 130,
         sizes: [[30, 40]], defaultSize: [30, 40] },
  CC1: { name: "קולאז׳ משולב", category: "collageRegular", bottomCm: 130,
         sizes: [], defaultSize: null,
         desc: "מרכז 50×70, מימין 30×40 ומעליו אלמנט אופקי, משמאל 21×30 למעלה וקישוט מתחתיו" },
  CC2: { name: "קולאז׳ אסימטרי", category: "collageRegular", bottomCm: 130,
         sizes: [], defaultSize: null,
         desc: "תמונה אנכית 50×70, מימין תמונה אופקית 50×40 מעט נמוכה יותר ומקרמה מעליה" }
};

/* Compatibility matrix — binding in Builder and Mix & Match.
   allowed | conditional (fit / proportion / safety / visual-load check)
   | blocked (never offered to the customer). Mirrors
   compatibility-matrix.json; keep the two in sync. */
var MATRIX = {
  W01: { pair: "allowed",     trio: "allowed",     six: "blocked",     collageSmall: "conditional", collageRegular: "blocked" },
  W02: { pair: "conditional", trio: "conditional", six: "blocked",     collageSmall: "conditional", collageRegular: "blocked" },
  W03: { pair: "conditional", trio: "conditional", six: "blocked",     collageSmall: "conditional", collageRegular: "blocked" },
  W04: { pair: "allowed",     trio: "allowed",     six: "blocked",     collageSmall: "blocked",     collageRegular: "blocked" },
  W05: { pair: "allowed",     trio: "allowed",     six: "conditional", collageSmall: "conditional", collageRegular: "conditional" },
  W06: { pair: "allowed",     trio: "allowed",     six: "conditional", collageSmall: "conditional", collageRegular: "conditional" },
  W07: { pair: "allowed",     trio: "allowed",     six: "conditional", collageSmall: "conditional", collageRegular: "conditional" },
  W08: { pair: "conditional", trio: "conditional", six: "conditional", collageSmall: "conditional", collageRegular: "conditional" }
};

var BLOCK_REASONS = {
  sixOnLower: "שישייה אינה מוצעת על צביעה תחתונה 120 ס״מ — היא מעמיסה על שטח הקיר העליון.",
  sixOnTwoThirds: "שישייה אינה מוצעת על צביעה בשני שלישים.",
  collageOnLower: "קולאז׳ רגיל אינו מוצע על צביעה תחתונה 120 ס״מ. קולאז׳ קטן אפשרי רק כגרסה מאושרת סטודיו שמידותיה המאומתות מתאימות למקטע הפנוי ולשטח שמעל קו הצבע.",
  collageOnTwoThirds: "על צביעה בשני שלישים מוצעים זוג או שלישייה בלבד — לא קולאז׳ כברירת מחדל."
};

function blockReason(treatmentId, category) {
  if (category === "six") {
    return treatmentId === "W04" ? BLOCK_REASONS.sixOnTwoThirds : BLOCK_REASONS.sixOnLower;
  }
  if (category === "collageRegular" || category === "collageSmall") {
    return treatmentId === "W04" ? BLOCK_REASONS.collageOnTwoThirds : BLOCK_REASONS.collageOnLower;
  }
  return "אפשרות זו אינה מוצעת בטיפול הקיר הנוכחי.";
}

function matrixStatus(treatmentId, compositionId) {
  return MATRIX[treatmentId][COMPOSITIONS[compositionId].category];
}

/* ---------------- layout (cm, origin = composition bottom-left) ---------------- */

function outer(nominal) { return nominal + OUTER_DELTA_CM; }

function frame(x, y, nominalW, nominalH) {
  return { kind: "frame", x: x, y: y, w: outer(nominalW), h: outer(nominalH),
           label: nominalW + "×" + nominalH };
}

function layoutComposition(compositionId, size) {
  var els = [], i, w, h;
  if (compositionId === "C02" || compositionId === "C03") {
    var n = compositionId === "C02" ? 2 : 3;
    w = outer(size[0]); h = outer(size[1]);
    for (i = 0; i < n; i++) els.push(frame(i * (w + GAP_CM), 0, size[0], size[1]));
  } else if (compositionId === "C06") {
    w = outer(30); h = outer(40);
    for (var r = 0; r < 2; r++)
      for (var c = 0; c < 3; c++)
        els.push(frame(c * (w + GAP_CM), r * (h + GAP_CM), 30, 40));
  } else if (compositionId === "CC1") {
    /* columns: left 21 wide | centre 50×70 | right 30 wide; gaps 10.
       Centre bottom = composition bottom (130). Right: 30×40 with a
       horizontal element above it. Left: 21×30 on top, decoration below. */
    var leftW = outer(21), centreW = outer(50), rightW = outer(30);
    var centreX = leftW + GAP_CM, rightX = centreX + centreW + GAP_CM;
    els.push(frame(centreX, 0, 50, 70));
    els.push(frame(rightX, 0, 30, 40));
    els.push({ kind: "h-element", x: rightX, y: outer(40) + GAP_CM,
               w: rightW, h: 18, label: "אלמנט אופקי" });
    els.push(frame(0, outer(70) - outer(30), 21, 30));
    els.push({ kind: "decor", x: 0, y: 0, w: leftW, h: 30, label: "קישוט" });
  } else if (compositionId === "CC2") {
    /* 50×70 main; 50×40 horizontal to its right, slightly lower than the
       main top; macramé above the horizontal frame. Lowest element
       bottom = 130. */
    els.push(frame(0, 0, 50, 70));
    var rx = outer(50) + GAP_CM, ry = 8;
    els.push(frame(rx, ry, 50, 40));
    els.push({ kind: "macrame", x: rx + 8, y: ry + outer(40) + GAP_CM,
               w: outer(50) - 16, h: 18, label: "מקרמה" });
  }
  var totalW = Math.max.apply(null, els.map(function (e) { return e.x + e.w; }));
  var totalH = Math.max.apply(null, els.map(function (e) { return e.y + e.h; }));
  return { elements: els, totalW: totalW, totalH: totalH };
}

/* ---------------- SVG elevation ----------------
   Drawing scale only: the illustrated wall segment is 280 cm wide and
   255 cm tall so proportions read correctly. Wall/ceiling dimensions
   are NOT labelled as facts — they are unverified for any real room. */
var WALL_W_CM = 280, WALL_H_CM = 255, SCALE = 2;
var ORIGIN_X = 78, FLOOR_Y = 566; // px; floor line, wall grows upward

function X(cmFromWallLeft) { return ORIGIN_X + cmFromWallLeft * SCALE; }
function Y(cmFromFloor) { return FLOOR_Y - cmFromFloor * SCALE; }
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }

function dimH(x1, x2, y, label) {
  return '<g class="dim"><line x1="' + x1 + '" y1="' + y + '" x2="' + x2 + '" y2="' + y + '"/>' +
    '<path d="M' + x1 + ' ' + y + ' l7 -2.6 v5.2 z"/><path d="M' + x2 + ' ' + y + ' l-7 -2.6 v5.2 z"/>' +
    '<text x="' + ((x1 + x2) / 2) + '" y="' + (y - 6) + '" text-anchor="middle">' + esc(label) + '</text></g>';
}
function dimV(x, yTop, yBottom, label) {
  var mid = (yTop + yBottom) / 2;
  return '<g class="dim"><line x1="' + x + '" y1="' + yTop + '" x2="' + x + '" y2="' + yBottom + '"/>' +
    '<path d="M' + x + ' ' + yTop + ' l-2.6 7 h5.2 z"/><path d="M' + x + ' ' + yBottom + ' l-2.6 -7 h5.2 z"/>' +
    '<text x="' + (x - 7) + '" y="' + mid + '" text-anchor="middle" transform="rotate(-90 ' + (x - 7) + ' ' + mid + ')">' + esc(label) + '</text></g>';
}
function extLine(x1, y1, x2, y2) {
  return '<line class="ext" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>';
}

function shade(hex, f) { // darken/lighten a #rrggbb tint for side returns
  var n = parseInt(hex.slice(1), 16);
  var r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  var g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  var b = Math.min(255, Math.round((n & 255) * f));
  return "rgb(" + r + "," + g + "," + b + ")";
}

function renderElevation(state) {
  var t = TREATMENTS[state.treatment];
  var comp = COMPOSITIONS[state.composition];
  var layout = layoutComposition(state.composition, state.size);
  var bottom = comp.bottomCm;
  var compLeftCm = (WALL_W_CM - layout.totalW) / 2; // centred on free segment
  var paint = state.shadeHex;
  var wallX = X(0), wallW = WALL_W_CM * SCALE, wallTop = Y(WALL_H_CM);
  var s = [];

  s.push('<svg viewBox="0 0 716 636" role="img" dir="ltr" aria-label="' +
    esc("חזית קיר מרכזי: " + t.name + ", " + comp.name +
        ", רוחב כולל " + layout.totalW + " ס״מ, תחתית " + bottom + " ס״מ מהרצפה") + '">');
  s.push('<defs>' +
    '<pattern id="mw-dots" width="11" height="11" patternUnits="userSpaceOnUse">' +
      '<circle cx="2" cy="2" r="1.15" fill="#695037" opacity="0.34"/></pattern>' +
    '<linearGradient id="mw-art" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#efe7d8"/><stop offset="1" stop-color="#e2d5bf"/></linearGradient>' +
    '<style>' +
      '.dim line{stroke:#796657;stroke-width:1}.dim path{fill:#796657}' +
      '.dim text{font:500 12.5px Heebo,sans-serif;fill:#4e3a28}' +
      '.ext{stroke:#cdbca6;stroke-width:1;stroke-dasharray:3 3}' +
      '.lbl{font:500 12px Heebo,sans-serif;fill:#695037}' +
      '.frame-label{font:500 12px Heebo,sans-serif;fill:#4e3a28}' +
    '</style></defs>');

  /* side returns / ceiling return (scope hints, not a room plan) */
  var sideW = 26;
  if (t.kind === "open-box" || t.kind === "full-all" || t.perimeter) {
    var sideFill = (t.kind === "lower" || t.kind === "lower-stickers" || t.kind === "lower-wallpaper")
      ? "#f3ecdf" : shade(paint, 0.88);
    s.push('<rect x="' + (wallX - sideW) + '" y="' + wallTop + '" width="' + sideW + '" height="' + (FLOOR_Y - wallTop) + '" fill="' + sideFill + '"/>');
    s.push('<rect x="' + (wallX + wallW) + '" y="' + wallTop + '" width="' + sideW + '" height="' + (FLOOR_Y - wallTop) + '" fill="' + sideFill + '"/>');
    if (t.kind === "lower" || t.kind === "lower-stickers" || t.kind === "lower-wallpaper") {
      s.push('<rect x="' + (wallX - sideW) + '" y="' + Y(PAINT_LINE_CM) + '" width="' + sideW + '" height="' + (PAINT_LINE_CM * SCALE) + '" fill="' + shade(paint, 0.88) + '"/>');
      s.push('<rect x="' + (wallX + wallW) + '" y="' + Y(PAINT_LINE_CM) + '" width="' + sideW + '" height="' + (PAINT_LINE_CM * SCALE) + '" fill="' + shade(paint, 0.88) + '"/>');
    }
    if (t.kind === "open-box") {
      s.push('<rect x="' + (wallX - sideW) + '" y="' + (wallTop - 20) + '" width="' + (wallW + 2 * sideW) + '" height="20" fill="' + shade(paint, 0.94) + '"/>');
      s.push('<text class="lbl" x="' + (wallX + wallW / 2) + '" y="' + (wallTop - 26) + '" text-anchor="middle">המשך בתקרה 1 מ׳</text>');
      s.push('<text class="lbl" x="' + (wallX - sideW / 2) + '" y="' + (FLOOR_Y + 34) + '" text-anchor="middle">1 מ׳</text>');
      s.push('<text class="lbl" x="' + (wallX + wallW + sideW / 2) + '" y="' + (FLOOR_Y + 34) + '" text-anchor="middle">1 מ׳</text>');
    }
  }

  /* wall base + treatment paint / wallpaper / stickers */
  s.push('<rect x="' + wallX + '" y="' + wallTop + '" width="' + wallW + '" height="' + (FLOOR_Y - wallTop) + '" fill="#fbf7ee"/>');
  if (t.kind === "lower" || t.kind === "lower-stickers" || t.kind === "lower-wallpaper") {
    s.push('<rect x="' + wallX + '" y="' + Y(PAINT_LINE_CM) + '" width="' + wallW + '" height="' + (PAINT_LINE_CM * SCALE) + '" fill="' + paint + '"/>');
    if (t.kind === "lower-wallpaper") {
      s.push('<rect x="' + wallX + '" y="' + wallTop + '" width="' + wallW + '" height="' + ((WALL_H_CM - PAINT_LINE_CM) * SCALE) + '" fill="url(#mw-dots)"/>');
    }
    if (t.kind === "lower-stickers") {
      var spots = [[26, 196], [58, 224], [92, 188], [196, 222], [228, 192], [254, 218], [40, 160], [240, 158]];
      spots.forEach(function (p, i) {
        var cx = X(p[0]), cy = Y(p[1]);
        if (i % 2 === 0) {
          s.push('<path d="M' + cx + ' ' + (cy - 7) + ' l2.1 4.6 5 .6 -3.7 3.4 1 4.9 -4.4 -2.5 -4.4 2.5 1 -4.9 -3.7 -3.4 5 -.6 z" fill="' + shade(paint, 0.82) + '" opacity="0.75"/>');
        } else {
          s.push('<circle cx="' + cx + '" cy="' + cy + '" r="4.5" fill="' + shade(paint, 0.82) + '" opacity="0.6"/>');
        }
      });
    }
  } else if (t.kind === "two-thirds") {
    var lineCm = WALL_H_CM * t.paintFraction;
    s.push('<rect x="' + wallX + '" y="' + Y(lineCm) + '" width="' + wallW + '" height="' + (lineCm * SCALE) + '" fill="' + paint + '"/>');
  } else if (t.kind === "wallpaper-full") {
    s.push('<rect x="' + wallX + '" y="' + wallTop + '" width="' + wallW + '" height="' + (FLOOR_Y - wallTop) + '" fill="' + shade(paint, 1.12) + '"/>');
    s.push('<rect x="' + wallX + '" y="' + wallTop + '" width="' + wallW + '" height="' + (FLOOR_Y - wallTop) + '" fill="url(#mw-dots)"/>');
  } else { /* full / full-all / open-box */
    s.push('<rect x="' + wallX + '" y="' + wallTop + '" width="' + wallW + '" height="' + (FLOOR_Y - wallTop) + '" fill="' + paint + '"/>');
  }
  s.push('<rect x="' + wallX + '" y="' + wallTop + '" width="' + wallW + '" height="' + (FLOOR_Y - wallTop) + '" fill="none" stroke="#cdbca6"/>');

  /* parquet floor */
  s.push('<rect x="' + (wallX - sideW) + '" y="' + FLOOR_Y + '" width="' + (wallW + 2 * sideW) + '" height="34" fill="#d9c3a5"/>');
  for (var px = wallX - sideW; px < wallX + wallW + sideW; px += 46) {
    s.push('<line x1="' + px + '" y1="' + FLOOR_Y + '" x2="' + (px - 12) + '" y2="' + (FLOOR_Y + 34) + '" stroke="#c3a982" stroke-width="1"/>');
  }
  s.push('<line x1="' + (wallX - sideW) + '" y1="' + (FLOOR_Y + 17) + '" x2="' + (wallX + wallW + sideW) + '" y2="' + (FLOOR_Y + 17) + '" stroke="#c3a982" stroke-width="1"/>');
  s.push('<line x1="' + (wallX - sideW) + '" y1="' + FLOOR_Y + '" x2="' + (wallX + wallW + sideW) + '" y2="' + FLOOR_Y + '" stroke="#796657" stroke-width="1.4"/>');

  /* composition elements */
  layout.elements.forEach(function (e) {
    var ex = X(compLeftCm + e.x), ey = Y(bottom + e.y + e.h);
    var ew = e.w * SCALE, eh = e.h * SCALE;
    var cx = ex + ew / 2, cy = ey + eh / 2;
    s.push('<rect x="' + (ex + 3) + '" y="' + (ey + 4) + '" width="' + ew + '" height="' + eh + '" fill="#4e3a28" opacity="0.14"/>');
    if (e.kind === "frame") {
      var inset = 7, mat = 9;
      s.push('<rect x="' + ex + '" y="' + ey + '" width="' + ew + '" height="' + eh + '" fill="#b98d5f"/>');
      s.push('<rect x="' + (ex + inset) + '" y="' + (ey + inset) + '" width="' + (ew - 2 * inset) + '" height="' + (eh - 2 * inset) + '" fill="#fdfaf4"/>');
      s.push('<rect x="' + (ex + inset + mat) + '" y="' + (ey + inset + mat) + '" width="' + (ew - 2 * (inset + mat)) + '" height="' + (eh - 2 * (inset + mat)) + '" fill="url(#mw-art)"/>');
      /* neutral generic motif — no collection artwork */
      var aw = ew - 2 * (inset + mat), ah = eh - 2 * (inset + mat);
      s.push('<path d="M' + (cx - aw * 0.22) + ' ' + (cy + ah * 0.24) + ' v-' + (ah * 0.26) +
             ' a' + (aw * 0.22) + ' ' + (aw * 0.22) + ' 0 0 1 ' + (aw * 0.44) + ' 0 v' + (ah * 0.26) +
             ' z" fill="' + shade(paint, 0.92) + '" opacity="0.55"/>');
      s.push('<text class="frame-label" x="' + cx + '" y="' + (ey + eh - 12) + '" text-anchor="middle">' + esc(e.label) + '</text>');
    } else if (e.kind === "macrame") {
      s.push('<line x1="' + ex + '" y1="' + ey + '" x2="' + (ex + ew) + '" y2="' + ey + '" stroke="#a98a68" stroke-width="3"/>');
      for (var mx = ex + 5; mx < ex + ew - 2; mx += 7) {
        var len = eh - 4 - Math.abs(mx - cx) * 0.22;
        s.push('<line x1="' + mx + '" y1="' + (ey + 2) + '" x2="' + mx + '" y2="' + (ey + len) + '" stroke="#c9b18c" stroke-width="1.6"/>');
      }
      s.push('<text class="frame-label" x="' + cx + '" y="' + (ey + eh + 14) + '" text-anchor="middle">' + esc(e.label) + '</text>');
    } else if (e.kind === "decor") {
      s.push('<circle cx="' + cx + '" cy="' + (ey + eh * 0.38) + '" r="' + Math.min(ew, eh) * 0.3 + '" fill="none" stroke="#a98a68" stroke-width="2.4"/>');
      s.push('<circle cx="' + cx + '" cy="' + (ey + eh * 0.38) + '" r="' + Math.min(ew, eh) * 0.16 + '" fill="' + shade(paint, 0.9) + '" opacity="0.7"/>');
      s.push('<text class="frame-label" x="' + cx + '" y="' + (ey + eh - 4) + '" text-anchor="middle">' + esc(e.label) + '</text>');
    } else { /* h-element */
      s.push('<rect x="' + ex + '" y="' + ey + '" width="' + ew + '" height="' + eh + '" rx="3" fill="#fdfaf4" stroke="#b98d5f" stroke-width="3"/>');
      s.push('<path d="M' + (ex + 8) + ' ' + (ey + eh - 8) + ' q' + (ew / 4) + ' -' + (eh * 0.55) + ' ' + (ew / 2) + ' 0 t' + (ew / 2 - 8) + ' 0" fill="none" stroke="' + shade(paint, 0.85) + '" stroke-width="2"/>');
      s.push('<text class="frame-label" x="' + cx + '" y="' + (ey + eh / 2 + 4) + '" text-anchor="middle">' + esc(e.label) + '</text>');
    }
  });

  /* dimensions: total width, gap, bottom height, paint line */
  var compLeftPx = X(compLeftCm), compRightPx = X(compLeftCm + layout.totalW);
  var compTopPx = Y(bottom + layout.totalH), compBottomPx = Y(bottom);
  var dimY = compTopPx - 26;
  s.push(extLine(compLeftPx, compTopPx - 4, compLeftPx, dimY - 8));
  s.push(extLine(compRightPx, compTopPx - 4, compRightPx, dimY - 8));
  s.push(dimH(compLeftPx, compRightPx, dimY, "רוחב כולל " + layout.totalW + " ס״מ"));

  /* one representative 10 cm gap between adjacent outer edges */
  var sorted = layout.elements.slice().sort(function (a, b) { return a.x - b.x || a.y - b.y; });
  for (var i = 0; i < sorted.length - 1; i++) {
    var a = sorted[i], b = sorted[i + 1];
    if (Math.abs((b.x - (a.x + a.w)) - GAP_CM) < 0.01 && b.y < a.y + a.h && a.y < b.y + b.h) {
      var gx1 = X(compLeftCm + a.x + a.w), gx2 = X(compLeftCm + b.x);
      var gy = Y(bottom + Math.max(a.y, b.y) + 6);
      s.push(extLine(gx1, gy - 14, gx1, gy + 16));
      s.push(extLine(gx2, gy - 14, gx2, gy + 16));
      s.push(dimH(gx1, gx2, gy, "10"));
      break;
    }
  }

  var dimX = compLeftPx - 30;
  s.push(extLine(compLeftPx - 4, compBottomPx, dimX - 8, compBottomPx));
  s.push(dimV(dimX, compBottomPx, FLOOR_Y, "תחתית " + bottom + " ס״מ מהרצפה"));

  if (t.paintLineCm) {
    var py = Y(t.paintLineCm);
    s.push('<line x1="' + wallX + '" y1="' + py + '" x2="' + (wallX + wallW) + '" y2="' + py + '" stroke="#695037" stroke-width="1.2"/>');
    s.push('<text class="lbl" x="' + (wallX + wallW - 8) + '" y="' + (py - 8) + '" text-anchor="end">קו צבע ' + t.paintLineCm + ' ס״מ</text>');
  } else if (t.paintFraction) {
    var ty = Y(WALL_H_CM * t.paintFraction);
    s.push('<line x1="' + wallX + '" y1="' + ty + '" x2="' + (wallX + wallW) + '" y2="' + ty + '" stroke="#695037" stroke-width="1.2"/>');
    s.push('<text class="lbl" x="' + (wallX + wallW - 8) + '" y="' + (ty - 8) + '" text-anchor="end">קו צבע — 2/3 מגובה הקיר</text>');
  }

  s.push('</svg>');
  return { svg: s.join(""), layout: layout };
}

/* ---------------- state + rendering ---------------- */

var state = { treatment: "W01", composition: "C02", size: [40, 50], shadeHex: "#a9b39b" };

export { TREATMENTS, COMPOSITIONS, MATRIX, matrixStatus, layoutComposition, renderElevation, GAP_CM }
