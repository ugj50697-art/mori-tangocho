// 森の単語帳 ― カードの動き（トップと Lesson ページで共通）
// 単語のデータは words.js（LESSONS）にある

function esc(s){
  return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}
function highlight(ex, word){
  var e = esc(ex);
  var base = word.split(" ")[0];
  var forms = [word, base, base+"s", base+"d", base+"ed", base.replace(/e$/,"")+"ing"];
  for (var i=0;i<forms.length;i++){
    var f = forms[i];
    var idx = e.toLowerCase().indexOf(f.toLowerCase());
    if (idx >= 0){
      return e.slice(0,idx) + '<span class="hl">' + e.slice(idx, idx+f.length) + '</span>' + e.slice(idx+f.length);
    }
  }
  return e;
}
// Lesson の呼び名（英検などは name を使う）
function lessonName(L){ return L.name || ("Lesson " + L.no); }
// 音声で読む形（～ や A・B が入る語句は say を使う）
function sayText(item){ return item.say || item.w.replace(/～/g, "").trim(); }

function findLesson(id){
  for (var i=0;i<LESSONS.length;i++){ if (LESSONS[i].id === id) return i; }
  return -1;
}

// ---- 「覚えた」の記録（この端末のブラウザだけに残る。消えても動くようにしてある） ----
function loadLearned(id){
  try{
    var v = JSON.parse(localStorage.getItem("mori-tango-" + id) || "[]");
    return Array.isArray(v) ? v : [];
  }catch(e){ return []; }
}
function saveLearned(id, list){
  try{ localStorage.setItem("mori-tango-" + id, JSON.stringify(list)); }catch(e){}
}

// ---- 録音ずみの音声（audio フォルダの MP3。AI の自然な声 Ava で作成） ----
// 例：audio/L6-01-w.mp3（単語）、audio/L6-01-ex.mp3（例文）、audio/L6-15-ex2.mp3（2つめの例文）
// 音声ファイルが読めないときだけ、ブラウザの読み上げ（speak）に切りかえる
var currentAudio = null;
function clipPath(lesson, num, kind){
  return "audio/" + lesson + "-" + (num < 10 ? "0" : "") + num + "-" + kind + ".mp3";
}
function resetExBtns(){
  document.querySelectorAll(".ex-speak-btn.playing").forEach(function(b){
    b.classList.remove("playing");
    b.textContent = "🔊 例文を聞く";
  });
}
function stopAll(){
  if (currentAudio){ currentAudio.pause(); currentAudio = null; }
  try{ if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }catch(e){}
  resetExBtns();
}
function playClip(src, text, rate, btn){
  stopAll();
  if (btn){ btn.classList.add("playing"); btn.textContent = "🔊 再生中…"; }
  var a = new Audio(src);
  var fellBack = false;
  function done(){ if (btn){ btn.classList.remove("playing"); btn.textContent = "🔊 例文を聞く"; } }
  function fallback(){
    if (fellBack) return;
    fellBack = true;
    if (currentAudio === a) currentAudio = null;
    speak(text, rate, btn);
  }
  a.onended = function(){ if (currentAudio === a) currentAudio = null; done(); };
  a.onerror = fallback;
  currentAudio = a;
  var p = a.play();
  if (p && p.catch) p.catch(function(err){
    if (err && err.name === "AbortError") return; // 別のボタンで止めたとき
    fallback();
  });
}

// ---- 声の選び方（音声ファイルが使えないときの予備） ----
var VOICE = null;
function voiceScore(v){
  var n = v.name, s = 0;
  if (/natural|neural/i.test(n)) s += 10;
  if (/online/i.test(n)) s += 3;
  if (/premium|enhanced/i.test(n)) s += 8;
  if (/google/i.test(n)) s += 6;
  if (/samantha|ava|allison|susan|zoe|evan|nathan|nicky|aaron/i.test(n)) s += 5;
  if (/aria|jenny|guy|ana|michelle|emma|brian|andrew|christopher|eric|roger|steffan/i.test(n)) s += 2;
  if (/^en[-_]US/i.test(v.lang)) s += 2;
  if (/david|zira|mark|fred|albert|bad news|bells|boing|bubbles|cellos|jester|organ|trinoids|whisper|zarvox|superstar|wobble|grandma|grandpa|rocko|shelley|eddy|flo|reed|sandy/i.test(n)) s -= 6;
  return s;
}
function pickVoice(){
  try{
    if (!("speechSynthesis" in window)) return;
    var en = window.speechSynthesis.getVoices().filter(function(v){ return /^en/i.test(v.lang); });
    if (!en.length) return;
    en.sort(function(a, b){ return voiceScore(b) - voiceScore(a); });
    VOICE = en[0];
  }catch(e){}
}
if ("speechSynthesis" in window){
  pickVoice();
  window.speechSynthesis.onvoiceschanged = pickVoice;
}
function speak(text, rate, btn){
  try{
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    resetExBtns();
    if (btn){ btn.classList.add("playing"); btn.textContent = "🔊 再生中…"; }
    if (!VOICE) pickVoice();
    var u = new SpeechSynthesisUtterance(text);
    if (VOICE){ u.voice = VOICE; u.lang = VOICE.lang; } else { u.lang = "en-US"; }
    u.rate = rate || 0.9;
    u.onend = u.onerror = function(){
      if (btn){ btn.classList.remove("playing"); btn.textContent = "🔊 例文を聞く"; }
    };
    window.speechSynthesis.speak(u);
  }catch(e){}
}

// ================================================================
//  トップ（index.html）：Lesson のカードを並べる
// ================================================================
function initIndex(){
  var list = document.getElementById("lessonList");
  var lastGroup = null;
  LESSONS.forEach(function(L){
    if (L.group && L.group !== lastGroup){
      var h = document.createElement("h2");
      h.className = "group-head";
      h.textContent = L.group;
      list.appendChild(h);
    }
    lastGroup = L.group;
    var total = L.words.length;
    var done = Math.min(loadLearned(L.id).length, total);
    var a = document.createElement("a");
    a.className = "lesson-card c-" + (L.color || "green");
    a.href = "lesson.html?l=" + encodeURIComponent(L.id);
    a.innerHTML =
      '<div class="lc-head"><div class="sec-no"><small>' + esc(L.tag || "LESSON") + '</small><b>' + esc(L.no) + '</b></div>' +
      '<div class="lc-title">' + esc(L.title) + '</div></div>' +
      '<p class="lc-ja">' + esc(L.ja) + '</p>' +
      '<div class="lc-meta"><span class="pill">' + total + ' 語</span><span class="pill">6枚ずつ・' + Math.ceil(total / 6) + 'セット</span><span>' + esc(L.pages || "") + '</span></div>' +
      '<div class="lc-progress"><div class="progress-track"><div class="progress-fill" style="width:' + (done / total * 100) + '%"></div></div>' +
      '<span>' + done + ' / ' + total + ' 覚えた</span></div>' +
      '<span class="lc-go">カードをめくる →</span>';
    list.appendChild(a);
  });
}

// ================================================================
//  Lesson ページ（lesson.html?l=L6）
// ================================================================
function initLesson(){
  var m = location.search.match(/[?&]l=([^&]+)/);
  var idx = findLesson(m ? decodeURIComponent(m[1]) : "");
  if (idx < 0){ location.replace("index.html"); return; }
  var L = LESSONS[idx];
  var TOTAL = L.words.length;
  var learned = loadLearned(L.id);

  document.body.classList.add("c-" + (L.color || "green"));
  var NAME = lessonName(L);
  document.title = NAME + " " + L.title + " ― 森の単語帳";
  document.getElementById("heroBadge").textContent = "森の単語帳 ・ " + (L.name ? L.name : "LESSON " + L.no);
  document.getElementById("heroTitle").innerHTML = '<span class="en">' + esc(L.title) + '</span><br />英単語フラッシュカード';
  document.getElementById("heroSub").textContent = L.ja + "（" + (L.pages || "") + "）。全" + TOTAL + "語。発音記号の横にカタカナの読み方つきだよ。";
  document.getElementById("totalNum").textContent = TOTAL;
  document.getElementById("progressBar").setAttribute("aria-valuemax", TOTAL);
  document.getElementById("finishBanner").textContent = "🎉 " + NAME + " の全" + TOTAL + "語コンプリート！ よくがんばったね。この調子でテストもばっちり！";
  var noteEl = document.getElementById("lessonNote");
  if (L.note){ noteEl.textContent = L.note; } else { noteEl.remove(); }

  // 前後の Lesson
  var prev = LESSONS[idx - 1], next = LESSONS[idx + 1];
  var nav = document.getElementById("lessonNav");
  if (prev) nav.insertAdjacentHTML("beforeend", '<a class="prev" href="lesson.html?l=' + encodeURIComponent(prev.id) + '">← ' + esc(lessonName(prev)) + '</a>');
  if (next) nav.insertAdjacentHTML("beforeend", '<a class="next" href="lesson.html?l=' + encodeURIComponent(next.id) + '">' + esc(lessonName(next)) + ' →</a>');

  function buildCard(item, num){
    var fc = document.createElement("div");
    fc.className = "fc";
    if (item.w.length >= 20) fc.classList.add("w-xlong");
    else if (item.w.length >= 12) fc.classList.add("w-long");
    if (item.ipa.length + item.kana.length >= 40) fc.classList.add("p-long");
    else if (item.ipa.length + item.kana.length >= 27) fc.classList.add("p-compact");
    var label = (L.tag ? L.no : L.id) + "-" + num;

    var back = '<div class="face-top"><span class="card-no">' + label + '</span><span class="done-badge">✓ 覚えた</span></div>';
    back += '<div class="meaning">' + esc(item.m) + '</div>';
    if (item.ex){
      back += '<div class="ex-label">' + (L.selfEx ? '例文' : '本文の例文') + ' ・ 🔊で聞けるよ</div>';
      back += '<div class="ex-item"><p class="ex-en">' + highlight(item.ex, item.hl || item.w) + '</p><div class="ex-actions"><button class="ex-speak-btn" type="button" aria-label="例文を音声で聞く">🔊 例文を聞く</button></div><p class="ex-ja">' + esc(item.ja) + '</p></div>';
      if (item.ex2){
        back += '<div class="ex-item"><p class="ex-en">' + highlight(item.ex2, item.hl || item.w) + '</p><div class="ex-actions"><button class="ex-speak-btn" type="button" aria-label="例文を音声で聞く">🔊 例文を聞く</button></div><p class="ex-ja">' + esc(item.ja2) + '</p></div>';
      }
    } else if (item.note){
      back += '<div class="ex-note">' + esc(item.note) + '</div>';
    }
    back += '<div class="tap-hint">タップで表に戻る</div>';

    fc.innerHTML =
      '<div class="flip" role="button" tabindex="0" aria-label="' + esc(item.w) + ' のカード。押すと裏返ります">' +
        '<div class="flip-inner">' +
          '<div class="face front">' +
            '<div class="face-top"><span class="card-no">' + label + '</span><span class="done-badge">✓ 覚えた</span></div>' +
            '<div class="word">' + esc(item.w) + '</div>' +
            '<div class="pron"><span class="ipa">' + esc(item.ipa) + '</span><span class="kana">' + esc(item.kana) + '</span></div>' +
            '<div class="speak-row"><button class="speak-btn" type="button">🔊 発音を聞く</button></div>' +
            '<div class="tap-hint">タップで意味を見る 👆</div>' +
          '</div>' +
          '<div class="face back">' + back + '</div>' +
        '</div>' +
      '</div>' +
      '<button class="learn-btn" type="button" aria-pressed="false"><span class="box"></span>覚えた</button>';

    var flip = fc.querySelector(".flip");
    function toggleFlip(){ fc.classList.toggle("flipped"); }
    flip.addEventListener("click", toggleFlip);
    flip.addEventListener("keydown", function(ev){
      if (ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); toggleFlip(); }
    });

    var speakBtn = fc.querySelector(".speak-btn");
    speakBtn.addEventListener("click", function(ev){
      ev.stopPropagation();
      playClip(clipPath(L.id, num, "w"), sayText(item), 0.9, null);
    });
    speakBtn.addEventListener("keydown", function(ev){ ev.stopPropagation(); });

    var sentences = [];
    if (item.ex) sentences.push(item.ex);
    if (item.ex2) sentences.push(item.ex2);
    fc.querySelectorAll(".ex-speak-btn").forEach(function(btn, i){
      btn.addEventListener("keydown", function(ev){ ev.stopPropagation(); });
      btn.addEventListener("click", function(ev){
        ev.stopPropagation();
        playClip(clipPath(L.id, num, i === 0 ? "ex" : "ex2"), sentences[i], 0.85, btn);
      });
    });

    var learnBtn = fc.querySelector(".learn-btn");
    function setLearned(on){
      fc.classList.toggle("learned", on);
      learnBtn.setAttribute("aria-pressed", on ? "true" : "false");
      learnBtn.querySelector(".box").textContent = on ? "✓" : "";
    }
    var KEY = item.key || item.w; // 同じ語が2回出るときは key で区別する
    if (learned.indexOf(KEY) >= 0) setLearned(true);
    learnBtn.addEventListener("click", function(){
      var on = !fc.classList.contains("learned");
      setLearned(on);
      var k = learned.indexOf(KEY);
      if (on && k < 0) learned.push(KEY);
      if (!on && k >= 0) learned.splice(k, 1);
      saveLearned(L.id, learned);
      updateProgress();
    });
    return fc;
  }

  // ---- 6枚ずつのセット ----
  var SET_SIZE = 6;
  var grid = document.getElementById("grid");
  var cards = L.words.map(function(item, i){ return buildCard(item, i + 1); });
  var order = cards.map(function(_, i){ return i; });
  var SETS = Math.ceil(cards.length / SET_SIZE);
  var cur = 0;
  try{ cur = parseInt(localStorage.getItem("mori-tango-set-" + L.id), 10) || 0; }catch(e){}
  if (cur < 0 || cur >= SETS) cur = 0;

  var setPills = document.getElementById("setPills");
  for (var k = 0; k < SETS; k++){
    (function(k){
      var b = document.createElement("button");
      b.type = "button";
      b.className = "set-pill";
      b.setAttribute("aria-label", "セット " + (k + 1));
      b.addEventListener("click", function(){ showSet(k, false); });
      setPills.appendChild(b);
    })(k);
  }
  function setCards(k){
    return order.slice(k * SET_SIZE, (k + 1) * SET_SIZE).map(function(i){ return cards[i]; });
  }
  function isSetDone(k){
    return setCards(k).every(function(c){ return c.classList.contains("learned"); });
  }
  function showSet(k, scroll){
    stopAll();
    cur = k;
    try{ localStorage.setItem("mori-tango-set-" + L.id, String(k)); }catch(e){}
    grid.innerHTML = "";
    setCards(k).forEach(function(c){ c.classList.remove("flipped"); grid.appendChild(c); });
    var first = k * SET_SIZE + 1, last = Math.min((k + 1) * SET_SIZE, cards.length);
    document.getElementById("setLabel").innerHTML = "セット <b>" + (k + 1) + "</b> / " + SETS + "<small>（" + first + "〜" + last + "枚目）</small>";
    document.getElementById("prevSet").disabled = (k === 0);
    document.getElementById("nextSet").disabled = (k === SETS - 1);
    refreshSets();
    if (scroll) document.getElementById("setTop").scrollIntoView({behavior: "smooth"});
  }
  function refreshSets(){
    Array.prototype.forEach.call(setPills.children, function(b, k){
      var d = isSetDone(k);
      b.textContent = d ? "✓" + (k + 1) : String(k + 1);
      b.classList.toggle("done", d);
      b.classList.toggle("current", k === cur);
      b.setAttribute("aria-current", k === cur ? "true" : "false");
    });
    var box = document.getElementById("setDone");
    if (isSetDone(cur)){
      var last = (cur === SETS - 1);
      box.innerHTML = '<p>🎉 セット ' + (cur + 1) + ' クリア！ ' + (last ? "これで最後のセットだよ。" : "この調子で次へ行こう！") + '</p>' +
        (last ? "" : '<button class="btn primary" type="button" id="goNext">次の6枚へ →</button>');
      box.classList.add("show");
      var g = document.getElementById("goNext");
      if (g) g.addEventListener("click", function(){ showSet(cur + 1, true); });
    } else {
      box.classList.remove("show");
      box.innerHTML = "";
    }
  }
  document.getElementById("prevSet").addEventListener("click", function(){ if (cur > 0) showSet(cur - 1, true); });
  document.getElementById("nextSet").addEventListener("click", function(){ if (cur < SETS - 1) showSet(cur + 1, true); });

  function updateProgress(){
    var done = cards.filter(function(c){ return c.classList.contains("learned"); }).length;
    var r = done / TOTAL;
    document.getElementById("doneCount").textContent = done;
    document.getElementById("progressFill").style.width = (r * 100) + "%";
    document.getElementById("progressBar").setAttribute("aria-valuenow", done);
    var msg = document.getElementById("progressMsg");
    if (done === 0) msg.textContent = "まずは1枚めくってみよう！";
    else if (r < 0.25) msg.textContent = "いいスタート！その調子 👍";
    else if (r < 0.5) msg.textContent = "半分が見えてきたよ！";
    else if (r < 0.75) msg.textContent = "折り返し地点を通過！";
    else if (done < TOTAL) msg.textContent = "ゴールまであと少し！";
    else msg.textContent = "全" + TOTAL + "語クリア！🎉";
    document.getElementById("finishBanner").classList.toggle("show", done === TOTAL);
    refreshSets();
  }

  // シャッフルは今のセットの6枚の中だけで混ぜる
  document.getElementById("shuffleBtn").addEventListener("click", function(){
    var s = cur * SET_SIZE, e = Math.min(s + SET_SIZE, order.length);
    for (var i = e - 1; i > s; i--){
      var j = s + Math.floor(Math.random() * (i - s + 1));
      var t = order[i]; order[i] = order[j]; order[j] = t;
    }
    showSet(cur, false);
  });
  document.getElementById("allFrontBtn").addEventListener("click", function(){
    grid.querySelectorAll(".fc").forEach(function(c){ c.classList.remove("flipped"); });
  });
  document.getElementById("allBackBtn").addEventListener("click", function(){
    grid.querySelectorAll(".fc").forEach(function(c){ c.classList.add("flipped"); });
  });
  document.getElementById("resetBtn").addEventListener("click", function(){
    if (!confirm(NAME + " の「覚えた」をすべて消します。いいですか？")) return;
    cards.forEach(function(c){
      c.classList.remove("learned");
      var b = c.querySelector(".learn-btn");
      b.setAttribute("aria-pressed", "false");
      b.querySelector(".box").textContent = "";
    });
    learned = [];
    saveLearned(L.id, learned);
    updateProgress();
  });

  showSet(cur, false);
  updateProgress();
}

if (document.body.dataset.page === "index") initIndex();
if (document.body.dataset.page === "lesson") initLesson();
