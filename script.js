/* ====== Built-in flashcards & questions (example) ====== */
function getFlashcards(topic){
  if(topic === 'ml_basics'){
    return [
      {front: "What is Machine Learning?", back: "Systems learn patterns from data to make predictions/decisions."},
      {front: "Supervised Learning", back: "Train with labeled data; predict outputs (e.g., regression, classification)."},
      {front: "Unsupervised Learning", back: "Train with unlabeled data; find structure (e.g., clustering, PCA)."},
      // ... (10 example cards already included earlier)
    ];
  }
  return [];
}

function getQuestions(topic){
  if(topic === 'ml_basics'){
    return [
      { q: "Which best describes Machine Learning?", options: ["Rule-based programming","Learning patterns from data","Manual labeling only","Random search"], answer: 1, explain: "ML builds statistical models that learn from data to predict/decide." },
      { q: "Supervised learning requires:", options: ["No data","Unlabeled data","Labeled input-output pairs","Only test data"], answer: 2, explain: "Supervised learning uses labeled pairs to map inputs to outputs." },
      // ... (short sample)
    ];
  }
  return [];
}

/* ====== parseNotesToCards: robust parser ====== */
function parseNotesToCards(text){
  if(!text || !text.trim()) return [];
  const lines = text.split(/\r?\n/).map(l=>l.trim());
  const cards = [];

  // Method 1: 'Question :: Answer'
  lines.forEach(line=>{
    if(line.includes('::')){
      const parts = line.split('::');
      const f = parts.shift().trim();
      const b = parts.join('::').trim();
      if(f && b) cards.push({front: f, back: b});
    }
  });
  if(cards.length) return cards;

  // Method 2: two-line blocks
  let i = 0;
  while(i < lines.length){
    if(!lines[i]) { i++; continue; }
    const q = lines[i++];
    while(i < lines.length && !lines[i]) i++;
    let a = '';
    if(i < lines.length) a = lines[i++];
    while(i < lines.length && !lines[i]) i++;
    if(q && a) cards.push({front: q, back: a});
  }
  if(cards.length) return cards;

  // Method 3: fallback paragraph -> sentences pairing
  const para = text.replace(/\s+/g,' ').trim();
  if(!para) return [];

  const sentences = para.split(/(?<=[.?!])\s+/).map(s => s.trim()).filter(Boolean);
  if(sentences.length === 1){
    const alt = para.split(/;|,(?=[^0-9])/).map(s => s.trim()).filter(Boolean);
    if(alt.length > 1){
      for(let idx=0; idx<alt.length; idx+=2){
        const f = alt[idx];
        const b = alt[idx+1] || ('See: ' + f);
        cards.push({front: shortenIfLong(f), back: b});
      }
      if(cards.length) return cards;
    }
  }

  for(let k=0;k<sentences.length;k+=2){
    const first = sentences[k];
    const second = sentences[k+1] || '';
    const q = shortenIfLong(first);
    const a = second || ('See: ' + first);
    cards.push({front: q, back: a});
  }
  return cards;
}
function shortenIfLong(text){
  const words = text.split(/\s+/);
  if(words.length <= 12) return text;
  return words.slice(0,10).join(' ') + '...';
}

/* ====== Generate MCQs from cards (and store them) ====== */
function generateQuestionsFromCards(topic){
  const builtin = getFlashcards(topic) || [];
  let custom = [];
  try { custom = JSON.parse(localStorage.getItem(`qc_custom_${topic}`) || '[]') || []; } catch(e){ custom = []; }

  const cards = [...custom, ...builtin].filter(c => c && (c.front || c.back));
  if(!cards.length) return [];

  const backs = cards.map(c => (c.back || '').trim()).filter(Boolean);
  const shuffled = cards.slice().sort(()=> Math.random() - 0.5);
  const maxQ = Math.min(10, shuffled.length);
  const questions = [];

  for(let i=0;i<maxQ;i++){
    const card = shuffled[i];
    const correct = (card.back || 'Answer').trim();

    const pool = backs.filter(b => b !== correct).slice();
    const distractors = [];
    while(distractors.length < 3 && pool.length){
      const idx = Math.floor(Math.random()*pool.length);
      distractors.push(pool.splice(idx,1)[0]);
    }
    while(distractors.length < 3){
      const alt = (cards[Math.floor(Math.random()*cards.length)].front || '').split(' ').slice(0,5).join(' ');
      distractors.push(alt || 'None of the above');
    }

    const opts = [correct, ...distractors].sort(()=> Math.random() - 0.5);
    const answerIndex = opts.indexOf(correct);

    questions.push({
      q: card.front || 'Question',
      options: opts,
      answer: answerIndex,
      explain: card.back || correct
    });
  }

  try { localStorage.setItem(`qc_questions_${topic}`, JSON.stringify(questions)); } catch(e){ console.warn('Could not save generated questions', e); }
  return questions;
}

function loadGeneratedQuestions(topic){
  try { return JSON.parse(localStorage.getItem(`qc_questions_${topic}`) || '[]') || []; } catch(e){ return []; }
}
function clearGeneratedQuestions(topic){ try { localStorage.removeItem(`qc_questions_${topic}`); } catch(e){} }

/* ====== UI helpers used by Study + Quiz pages ====== */
function flipCard(card){
  const front = card.querySelector(".front");
  const back = card.querySelector(".back");
  const isFront = getComputedStyle(front).display !== "none";
  front.style.display = isFront ? "none" : "block";
  back.style.display = isFront ? "block" : "none";
}

/* ====== Quiz rendering & grading (used by quiz.html) ====== */
function renderQuiz(questions, container){
  questions.forEach((q, i)=>{
    const div = document.createElement('div');
    div.className = 'question';
    div.dataset.index = i;
    div.innerHTML = `
      <h4>${i+1}. ${q.q}</h4>
      <div class="options">
        ${q.options.map((opt, j)=>`
          <label>
            <input type="radio" name="q${i}" value="${j}">
            ${opt}
          </label>
        `).join('')}
      </div>
      <div class="feedback" id="fb-${i}">
        <div class="msg"></div>
        <div class="explain"></div>
      </div>
    `;
    container.appendChild(div);
  });
}

function gradeQuiz(questions, container){
  let score = 0;
  questions.forEach((q, i)=>{
    const chosen = container.querySelector(`input[name="q${i}"]:checked`);
    const fb = container.querySelector(`#fb-${i}`);
    const msg = fb.querySelector('.msg');
    const exp = fb.querySelector('.explain');

    if(!chosen){
      fb.className = 'feedback wrong';
      fb.style.display = 'block';
      msg.textContent = "⚠️ Not answered.";
      exp.textContent = `Correct: ${q.options[q.answer]}. ${q.explain}`;
      return;
    }

    const isCorrect = Number(chosen.value) === q.answer;
    if(isCorrect) {
      score++;
      fb.className = 'feedback correct';
      msg.textContent = "✅ Correct!";
    } else {
      fb.className = 'feedback wrong';
      msg.textContent = "❌ Wrong.";
    }
    fb.style.display = 'block';
    exp.textContent = `Correct: ${q.options[q.answer]}. ${q.explain}`;
  });
  return {score, total: questions.length};
}
