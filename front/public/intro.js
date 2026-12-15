// 시작 애니메이션 (팀장 2026-12-15): 책이 펼쳐지고, 서비스 아이콘의 펜촉이 registro를 쓰고 마침표를 찍으면 책 속으로 들어가 홈이 나온다.
// 앱(React)을 다 받기 전에 바로 보여야 해서 앱과 따로 index.html이 먼저 읽는다. 그동안 홈은 뒤에서 준비된다.
// - 홈 주소(/, /blog)로 처음 들어올 때 한 번만. 글 주소로 들어왔거나 이 탭에서 이미 봤으면 나오지 않는다. /blog?intro=1은 늘 다시 보여 준다.
// - 누르거나 아무 키나 치면 건너뛴다. 기기에서 "동작 줄이기"를 켰으면 나오지 않는다.
// 글자 획: Hershey Script (Dr. A. V. Hershey, U.S. National Bureau of Standards)를 부드럽게 다듬은 것. 쓰는 순서대로 있다.
(function () {
  "use strict";
  var SEEN = "registro.intro";
  var home = /^\/(blog\/?)?$/.test(location.pathname);
  var again = new URLSearchParams(location.search).has("intro");
  var seen = false;
  // 저장소를 막아 둔 브라우저에서는 매번 나오지 않게, 읽지 못하면 본 것으로 친다.
  try { seen = sessionStorage.getItem(SEEN) === "1"; sessionStorage.setItem(SEEN, "1"); } catch (e) { seen = true; }
  if (!home || (seen && !again) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var STROKES = [
    "M0.0 34.8C0.0 34.8 3.0 30.5 4.3 28.3C5.2 26.9 6.5 23.9 6.5 23.9C6.5 23.9 6.5 28.3 6.5 28.3C6.5 28.3 10.9 27.7 13.0 28.3C14.0 28.5 14.9 29.5 15.2 30.4C15.7 31.8 15.5 33.4 15.2 34.8C14.8 37.0 13.6 39.1 13.0 41.3C12.9 42.0 12.7 42.8 13.0 43.5C13.5 44.4 14.3 45.2 15.2 45.7C15.9 46.0 16.7 45.9 17.4 45.7C18.9 45.1 20.4 44.4 21.7 43.5C22.6 42.9 23.3 42.1 23.9 41.3C25.5 39.2 28.3 34.8 28.3 34.8",
    "M30.4 41.3C30.4 41.3 33.4 40.0 34.8 39.1C35.6 38.6 36.4 37.8 37.0 37.0C37.9 35.6 38.7 34.2 39.1 32.6C39.5 31.2 39.6 29.6 39.1 28.3C38.8 27.3 37.9 26.5 37.0 26.1C36.3 25.8 35.5 25.9 34.8 26.1C33.2 26.6 31.6 27.1 30.4 28.3C29.3 29.4 28.6 31.0 28.3 32.6C27.8 34.7 27.8 37.0 28.3 39.1C28.6 40.7 29.3 42.3 30.4 43.5C31.6 44.6 33.2 45.3 34.8 45.7C36.2 46.0 37.7 46.0 39.1 45.7C40.7 45.3 42.1 44.4 43.5 43.5C44.3 42.9 45.0 42.1 45.7 41.3C47.2 39.2 50.0 34.8 50.0 34.8",
    "M69.6 32.6C69.6 32.6 68.5 29.4 67.4 28.3C66.2 27.1 64.6 26.5 63.0 26.1C61.6 25.7 60.1 25.7 58.7 26.1C57.1 26.5 55.7 27.4 54.3 28.3C53.5 28.8 52.7 29.6 52.2 30.4C51.3 31.8 50.4 33.2 50.0 34.8C49.6 36.2 49.6 37.7 50.0 39.1C50.4 40.7 51.0 42.3 52.2 43.5C53.3 44.6 54.9 45.3 56.5 45.7C57.9 46.0 59.5 46.0 60.9 45.7C62.4 45.3 63.9 44.4 65.2 43.5C66.1 42.9 67.4 41.3 67.4 41.3",
    "M71.7 26.1C71.7 26.1 69.1 36.3 67.4 41.3C64.7 49.4 61.7 57.3 58.7 65.2C58.1 66.7 57.7 68.4 56.5 69.6C55.4 70.7 53.8 71.7 52.2 71.7C51.1 71.7 50.3 70.5 50.0 69.6C49.5 68.2 49.7 66.6 50.0 65.2C50.4 63.0 50.9 60.6 52.2 58.7C53.9 56.1 56.3 54.1 58.7 52.2C60.7 50.5 63.0 49.2 65.2 47.8C66.6 47.0 68.2 46.5 69.6 45.7C71.8 44.3 74.1 43.0 76.1 41.3C78.4 39.3 80.8 37.3 82.6 34.8C84.5 32.1 87.0 26.1 87.0 26.1C87.0 26.1 83.7 34.7 82.6 39.1C82.3 40.5 82.2 42.1 82.6 43.5C82.9 44.5 83.9 45.2 84.8 45.7C85.4 46.0 86.3 45.9 87.0 45.7C88.5 45.1 90.0 44.4 91.3 43.5C92.2 42.9 92.9 42.1 93.5 41.3C95.0 39.2 96.4 37.0 97.8 34.8C99.3 32.6 100.8 30.5 102.2 28.3C103.0 26.9 104.3 23.9 104.3 23.9C104.3 23.9 103.8 26.9 104.3 28.3C105.3 30.7 107.4 32.5 108.7 34.8C109.5 36.2 110.5 37.6 110.9 39.1C111.2 40.5 111.7 42.3 110.9 43.5C110.0 44.8 106.5 45.7 106.5 45.7",
    "M97.8 43.5C97.8 43.5 100.6 45.4 102.2 45.7C105.0 46.1 108.0 46.1 110.9 45.7C112.5 45.4 113.9 44.4 115.2 43.5C116.1 42.9 116.8 42.1 117.4 41.3C119.0 39.2 120.3 37.0 121.7 34.8C123.2 32.6 124.8 30.5 126.1 28.3C127.7 25.4 130.4 19.6 130.4 19.6",
    "M137.0 0.0C137.0 0.0 127.9 26.0 123.9 39.1C123.5 40.5 123.5 42.1 123.9 43.5C124.2 44.5 125.1 45.3 126.1 45.7C127.5 46.1 129.0 46.0 130.4 45.7C132.0 45.3 133.4 44.4 134.8 43.5C135.6 42.9 136.3 42.1 137.0 41.3C138.5 39.2 139.9 37.0 141.3 34.8C142.8 32.6 144.3 30.5 145.7 28.3C146.5 26.9 147.8 23.9 147.8 23.9C147.8 23.9 147.8 28.3 147.8 28.3C147.8 28.3 152.2 27.7 154.3 28.3C155.3 28.5 156.2 29.5 156.5 30.4C157.0 31.8 156.8 33.4 156.5 34.8C156.1 37.0 154.9 39.1 154.3 41.3C154.2 42.0 154.0 42.8 154.3 43.5C154.8 44.4 155.6 45.2 156.5 45.7C157.2 46.0 158.0 45.9 158.7 45.7C160.2 45.1 161.7 44.4 163.0 43.5C163.9 42.9 164.6 42.1 165.2 41.3C166.8 39.2 169.6 34.8 169.6 34.8",
    "M182.6 26.1C182.6 26.1 179.7 25.7 178.3 26.1C176.7 26.5 175.3 27.4 173.9 28.3C173.1 28.8 172.3 29.6 171.7 30.4C170.8 31.8 170.0 33.2 169.6 34.8C169.2 36.2 169.2 37.7 169.6 39.1C170.0 40.7 170.6 42.3 171.7 43.5C172.9 44.6 174.5 45.3 176.1 45.7C177.5 46.0 179.0 46.0 180.4 45.7C182.0 45.3 183.4 44.4 184.8 43.5C185.6 42.9 186.4 42.2 187.0 41.3C187.9 40.0 188.7 38.5 189.1 37.0C189.5 35.6 189.5 34.0 189.1 32.6C188.7 31.0 188.1 29.4 187.0 28.3C185.8 27.1 184.2 26.1 182.6 26.1C181.6 26.1 180.8 27.3 180.4 28.3C180.0 29.6 180.1 31.2 180.4 32.6C180.8 34.2 181.5 35.8 182.6 37.0C183.8 38.1 185.4 38.8 187.0 39.1C189.1 39.6 191.3 39.6 193.5 39.1C195.1 38.8 196.5 37.9 197.8 37.0C198.7 36.4 200.0 34.8 200.0 34.8",
    "M89.1 15.2C89.1 15.2 89.1 17.4 89.1 17.4C89.1 17.4 91.3 17.4 91.3 17.4C91.3 17.4 91.3 15.2 91.3 15.2C91.3 15.2 89.1 15.2 89.1 15.2",
    "M123.9 17.4C123.9 17.4 139.1 17.4 139.1 17.4",
  ];
  var WORD = { x: 285, y: 128 };          // 낱말이 놓이는 자리(책 좌표, 펼친 책 520 × 340)
  var DOT = { x: 210, y: 44 };            // 마침표(낱말 좌표)
  // 장면 시간(ms)
  var OPEN = [200, 950], WRITE = [900, 2750], TAP = [2750, 3130], DIVE = [3130, 4030];
  var FADE = 420, LEAST_FRAME = 50, WAIT_HOME = 4000;

  var NIB = '<path d="M0 0L-15-23l8-18H7l8 18z" fill="#a1452f"/><path d="M0 0V-18" stroke="#fffdf8" stroke-width="2.4"/><circle cy="-22" r="3.8" fill="#fffdf8"/>';
  var MARK = '<svg class="ri-mark" viewBox="-32-53 64 64"><path d="M0 0L-15-23l8-18H7l8 18z" fill="#fffdf8"/><path d="M0 0V-18" stroke="#a1452f" stroke-width="3.5"/><circle cy="-22" r="4.5" fill="#a1452f"/></svg>';
  var leaf = '<div class="ri-leaf"><i class="ri-face ri-paper is-right"></i><i class="ri-face ri-paper is-left ri-back"></i></div>';
  var root = document.createElement("div");
  root.id = "registro-intro";
  root.setAttribute("aria-hidden", "true");
  root.innerHTML =
    '<div class="ri-book"><div class="ri-shadow"></div><div class="ri-board"></div><div class="ri-block"></div><div class="ri-paper ri-page is-right"></div>' + leaf + leaf + leaf +
    '<div class="ri-cover"><div class="ri-face ri-front">' + MARK + '</div><div class="ri-face ri-inside ri-back"><i class="ri-paper is-left"></i></div></div>' +
    '<svg class="ri-ink" viewBox="0 0 520 340"><g transform="translate(' + WORD.x + " " + WORD.y + ')" fill="none" stroke="#3b2a22" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round">' +
    STROKES.map(function (d) { return '<path d="' + d + '"/>'; }).join("") + '</g><circle class="ri-dot" r="4.4" fill="#a1452f"/><circle class="ri-ring" r="4" fill="none" stroke="#a1452f"/>' +
    '<ellipse class="ri-pen-shadow" rx="13" ry="4" fill="#3b2a22"/><g class="ri-pen"><g transform="rotate(34)"><path d="M-7-41h14l2-62a9 9 0 0 0-18 0z" fill="#2b2422"/><path d="M-7.600-47h15.200v6h-15.200z" fill="#d9a066"/>' + NIB + "</g></g></svg></div>" +
    '<div class="ri-white"></div>';

  var style = document.createElement("style");
  style.textContent = [
    '#registro-intro{position:fixed;inset:0;z-index:2147483000;overflow:hidden;perspective:2400px;background:#f2e9e1;cursor:pointer;touch-action:none;user-select:none;transition:background .4s}',
    ':root[data-theme="dark"] #registro-intro{background:#171311}',
    '#registro-intro i{display:block}',
    '#registro-intro .ri-book{position:absolute;left:50%;top:50%;width:520px;height:340px;transform-origin:0 0;transform-style:preserve-3d}',
    '#registro-intro .ri-shadow{position:absolute;left:262px;top:14px;width:258px;height:340px;border-radius:8px;background:#2b2422;opacity:.2;filter:blur(16px)}',
    '#registro-intro .ri-board{position:absolute;left:260px;top:-7px;width:268px;height:354px;border-radius:2px 9px 9px 2px;background:#8a3826}',
    '#registro-intro .ri-block{position:absolute;left:260px;top:2px;width:263px;height:340px;border-radius:0 4px 4px 0;background:repeating-linear-gradient(90deg,#e9dfd2 0 1px,#fbf6ee 1px 2px)}',
    '#registro-intro .ri-page{position:absolute;left:260px;top:0;width:260px;height:340px}',
    '#registro-intro .ri-paper{background-color:#fffdf8;border-radius:0 4px 4px 0}',
    '#registro-intro .ri-paper.is-right{background-image:linear-gradient(90deg,rgba(90,62,44,.2),rgba(90,62,44,.05) 7%,transparent 18%)}',
    '#registro-intro .ri-paper.is-left{border-radius:4px 0 0 4px;background-image:linear-gradient(270deg,rgba(90,62,44,.2),rgba(90,62,44,.05) 7%,transparent 18%)}',
    '#registro-intro .ri-leaf,#registro-intro .ri-cover{position:absolute;left:260px;top:0;width:260px;height:340px;transform-origin:0 50%;transform-style:preserve-3d}',
    '#registro-intro .ri-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}',
    '#registro-intro .ri-leaf .ri-face{box-shadow:inset 0 0 0 1px rgba(90,62,44,.1)}',
    '#registro-intro .ri-back{transform:rotateY(180deg)}',
    '#registro-intro .ri-front,#registro-intro .ri-inside{inset:-7px -8px -7px 0;background:#a1452f}',
    '#registro-intro .ri-front{border-radius:2px 9px 9px 2px;background-image:linear-gradient(90deg,rgba(0,0,0,.28),rgba(0,0,0,.05) 6%,rgba(255,255,255,.12) 8%,transparent 13%)}',
    '#registro-intro .ri-front::after{content:"";position:absolute;inset:20px 18px 20px 30px;border:1.5px solid rgba(255,253,248,.45);border-radius:4px}',
    '#registro-intro .ri-inside{border-radius:9px 2px 2px 9px;background-color:#8a3826}',
    '#registro-intro .ri-inside i{position:absolute;inset:7px 0 7px 8px}',
    '#registro-intro .ri-mark{position:absolute;left:50%;top:50%;width:128px;height:128px;margin:-64px 0 0 -58px}',
    '#registro-intro .ri-ink{position:absolute;inset:0;width:520px;height:340px;overflow:visible;transform:translateZ(3px)}',
    '#registro-intro .ri-white{position:absolute;inset:0;background:#fffdf9;opacity:0}',
  ].join("\n");
  document.head.appendChild(style);
  document.body.appendChild(root);

  var $ = function (s) { return root.querySelector(s); };
  var book = $(".ri-book"), cover = $(".ri-cover"), leaves = root.querySelectorAll(".ri-leaf"), ink = $(".ri-ink"), pen = $(".ri-pen"), penShadow = $(".ri-pen-shadow"), dot = $(".ri-dot"), ring = $(".ri-ring"), white = $(".ri-white"), word = ink.querySelector("g");
  var paths = [].slice.call(word.querySelectorAll("path")).map(function (el) { var n = el.getTotalLength(); el.style.strokeDasharray = n + " " + (n + 9); el.style.strokeDashoffset = n; return { el: el, n: n }; });
  // 획을 시간 순서로 편다: 쓰는 구간은 길이만큼, 펜을 떼고 옮기는 구간은 거리의 절반만큼
  var plan = [], total = 0;
  paths.forEach(function (p, i) {
    var a = p.el.getPointAtLength(0);
    if (i) { var b = paths[i - 1].el.getPointAtLength(paths[i - 1].n), far = Math.hypot(a.x - b.x, a.y - b.y); plan.push({ from: b, to: a, at: total, n: 7 + far * 0.45, far: far }); total += 7 + far * 0.45; }
    plan.push({ path: p, at: total, n: p.n }); total += p.n;
  });
  var end = paths[paths.length - 1].el.getPointAtLength(paths[paths.length - 1].n);

  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var part = function (t, range) { return clamp((t - range[0]) / (range[1] - range[0])); };
  var inOut = function (v) { return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };
  var soft = function (v) { return v * v * (3 - 2 * v); };
  var mix = function (a, b, v) { return a + (b - a) * v; };

  function movePen(x, y, lift, show) {
    pen.style.opacity = show; penShadow.style.opacity = show * mix(0.22, 0.08, clamp(lift / 24));
    pen.setAttribute("transform", "translate(" + (WORD.x + x + lift * 0.35) + " " + (WORD.y + y - lift) + ") rotate(" + (Math.sin(x / 9) * 2.2) + ")");
    penShadow.setAttribute("transform", "translate(" + (WORD.x + x + 11 + lift * 0.5) + " " + (WORD.y + y + 2) + ")");
  }

  function write(done) {
    var at = done * total, where = end, lift = 0;
    plan.forEach(function (s) {
      var v = clamp((at - s.at) / s.n);
      if (s.path) s.path.el.style.strokeDashoffset = s.path.n * (1 - v);
      if (at < s.at || at > s.at + s.n) return;
      if (s.path) { where = s.path.el.getPointAtLength(s.path.n * v); lift = 0; }
      else { var e = soft(v); where = { x: mix(s.from.x, s.to.x, e), y: mix(s.from.y, s.to.y, e) }; lift = Math.sin(v * Math.PI) * Math.min(9, 2 + s.far * 0.12); }
    });
    return { x: where.x, y: where.y, lift: lift };
  }

  function draw(t) {
    var vw = innerWidth, vh = innerHeight, small = vw < 700;
    var opened = inOut(part(t, OPEN)), near = soft(part(t, [OPEN[0] + 250, WRITE[0] + 500])), dive = part(t, DIVE), in3 = Math.pow(dive, 3.2);
    var wide = Math.min(vw * 0.86 / 520, vh * 0.72 / 340, 1.5);                       // 펼친 책이 다 보이는 크기
    var close = Math.min(vw * 0.82 / 260, vh * 0.8 / 340, small ? 2 : wide * 1.18);   // 쓰는 쪽으로 다가간 크기
    var full = Math.max(vw / 2 / 130, vh / 2 / 150) * 2.1;                            // 종이가 화면을 덮는 크기
    var scale = mix(mix(wide, close, near), full, in3);
    var fx = mix(mix(mix(390, 260, opened), small ? 390 : 335, near), 390, soft(clamp(dive * 1.6)));
    var fy = mix(170, 182, soft(dive));
    book.style.opacity = part(t, [0, 220]);
    book.style.transform = "rotateX(" + mix(24, 0, Math.max(near * 0.55, soft(dive))) + "deg) scale(" + scale + ") translate(" + -fx + "px," + (-fy + (1 - soft(part(t, [0, 320]))) * 26) + "px)";
    cover.style.transform = "rotateY(" + -180 * opened + "deg) translateZ(2.4px)";
    for (var i = 0; i < leaves.length; i++) {
      var turned = inOut(part(t, [OPEN[0] + 130 + i * 75, OPEN[1] + 60 + i * 75])), dim = Math.sin(turned * Math.PI) * 34; // 서 있는 종이일수록 그늘진다
      leaves[i].style.transform = "rotateY(" + -180 * turned + "deg) translateZ(" + (1.8 - i * 0.5) + "px)";
      var shade = "rgb(" + (255 - dim) + "," + (253 - dim * 1.15) + "," + (248 - dim * 1.35) + ")";
      leaves[i].firstChild.style.backgroundColor = leaves[i].lastChild.style.backgroundColor = shade;
    }
    var show = part(t, [WRITE[0] - 60, WRITE[0] + 120]), tap = part(t, TAP);
    if (t < TAP[0]) { var w = write(part(t, [WRITE[0] + 80, WRITE[1]])); movePen(w.x + (1 - show) * 46, w.y - (1 - show) * 34, w.lift + (1 - show) * 20, show); }
    else {
      write(1);
      // 마침표: 옮겨 가며 들었다가(0~0.45) 톡 내려찍고(~0.62) 물러난다
      var go = soft(clamp(tap / 0.45)), down = clamp((tap - 0.45) / 0.17), off = soft(clamp((tap - 0.74) / 0.26));
      movePen(mix(end.x, DOT.x, go) + off * 34, mix(end.y, DOT.y, go) - off * 22, go * 17 * (1 - down * down) + off * 22, 1 - off);
    }
    var hit = clamp((tap - 0.6) / 0.14), wave = clamp((tap - 0.6) / 0.4), at = "translate(" + (WORD.x + DOT.x) + " " + (WORD.y + DOT.y) + ") scale(";
    dot.setAttribute("transform", at + (hit < 1 ? hit * (2.2 - hit * 1.2) : 1) + ")");
    ring.setAttribute("transform", at + (1 + wave * 3.2) + ")"); ring.style.opacity = wave > 0 ? (1 - wave) * 0.55 : 0;
    ink.style.opacity = 1 - clamp((dive - 0.66) / 0.24);
    white.style.opacity = soft(clamp((dive - 0.7) / 0.28));
  }

  var t = 0, last = 0, over = false, since = performance.now();
  function finish(ms) {
    if (over) return;
    over = true;
    root.style.transition = "opacity " + ms + "ms ease"; root.style.opacity = "0"; root.style.pointerEvents = "none";
    removeEventListener("keydown", skip, true);
    setTimeout(function () { root.remove(); style.remove(); }, ms + 40);
  }
  function skip() { finish(220); }
  // 홈이 그려졌는지: 아직이면 흰 화면에서 조금 기다린다(너무 늦으면 그냥 연다).
  function ready() { var app = document.getElementById("root"); return !!app && app.childElementCount > 0 && app.offsetHeight > 200; }
  function frame(now) {
    if (over) return;
    t += Math.min(now - last, LEAST_FRAME); last = now; // 앱을 읽느라 멈칫해도 장면을 건너뛰지 않는다
    draw(Math.min(t, DIVE[1]));
    if (t < DIVE[1]) return requestAnimationFrame(frame);
    var wait = function () { if (ready() || performance.now() - since > DIVE[1] + WAIT_HOME) finish(FADE); else if (!over) setTimeout(wait, 60); };
    wait();
  }
  function start() { since = last = performance.now(); requestAnimationFrame(frame); }
  root.addEventListener("pointerdown", skip);
  root.addEventListener("wheel", function (e) { e.preventDefault(); }, { passive: false });
  addEventListener("keydown", skip, true);
  draw(0);
  // 뒤쪽 탭으로 열었으면 그 탭을 볼 때 시작한다.
  if (document.hidden) document.addEventListener("visibilitychange", function on() { if (!document.hidden) { document.removeEventListener("visibilitychange", on); start(); } });
  else start();
  if (location.hostname === "localhost") window.__intro = { at: function (ms) { over = true; draw(ms); } }; // 장면 확인용
})();
