/* ===== 方向感 — 主逻辑 ===== */

// ========== 全局状态 ==========
const state = {
  apiKey: '',
  userData: {
    background: '',
    experiences: [],
    tech: [],
    hours: '',
    timeline: '',
    interests: [],
    dislikes: []
  },
  screeningAnswers: [], // [{questionIndex, role}]
  assignedTaskType: '', // 'pm' | 'project' | 'content' | 'ecommerce'
  taskResponse: '',
  analysisResult: null, // API 返回的分析结果
  selectedRole: '' // 用户最终选择的岗位
};

// ========== 岗位角色映射 ==========
const ROLE_KEYS = ['pm', 'project', 'content', 'ecommerce'];
const ROLE_NAMES = {
  pm: '产品经理',
  project: '项目经理',
  content: '内容运营',
  ecommerce: '电商运营'
};
const ROLE_NAMES_EN = {
  pm: 'Product Manager',
  project: 'Project Manager',
  content: 'Content Strategist',
  ecommerce: 'E-commerce Operator'
};

// ========== 5道分流题 ==========
const screeningQuestions = [
  {
    id: 1,
    scenario: '你在一个课程小组里，项目做到一半，大家做了很多工作但方向开始混乱。有人想做A方向，有人想做B方向，讨论了很久没有结论。',
    prompt: '你倾向于先做什么？',
    options: [
      { text: '暂停讨论，先搞清楚这个项目最终要给谁看、解决什么问题，再决定方向。', role: 'pm' },
      { text: '列出已完成和未完成的部分，重新分配任务，设定下次讨论的截止时间。', role: 'project' },
      { text: '把双方观点整理成清晰的对比，让大家直观看到各自利弊，再来讨论。', role: 'content' },
      { text: '看哪个方向在现有时间和资源下更容易做出成果，优先选可行的。', role: 'ecommerce' }
    ]
  },
  {
    id: 2,
    scenario: '一个朋友请你推荐一家聚餐餐厅，说"好吃就行，其他无所谓"。但你知道他之前对推荐不太满意。',
    prompt: '你会怎么做？',
    options: [
      { text: '先不急着推荐。问几个问题：几个人、什么场合、有没有忌口、预算多少。搞清楚了再推荐。', role: 'pm' },
      { text: '给他3个选项，分别说明每家适合什么情况、人均多少、需不需要订位，让他自己决定。', role: 'project' },
      { text: '不只说名字，还简单描述每家店的特色和氛围——"这家适合安静聊天，那家热闹适合一群人"，帮他想象实际体验。', role: 'content' },
      { text: '推荐最近去过觉得性价比最高的，如果不合适下次换一家就行，先试再说。', role: 'ecommerce' }
    ]
  },
  {
    id: 3,
    scenario: '你在帮一个社团宣传活动。海报和推文都发出去了，但报名的人很少。',
    prompt: '你首先会检查什么？',
    options: [
      { text: '问几个看到推文但没报名的人，了解他们为什么没报名——时间不合适、主题不感兴趣，还是其他原因。', role: 'pm' },
      { text: '检查宣传各个环节有没有出问题：推文是不是被其他信息淹没了、海报位置对不对、报名流程是不是太复杂。', role: 'project' },
      { text: '重新看推文和海报的内容——标题够不够吸引人、活动亮点说清楚没有、是不是一眼就能看懂。', role: 'content' },
      { text: '看数据：推文阅读量多少、报名链接点击量多少、转化率卡在哪一步。', role: 'ecommerce' }
    ]
  },
  {
    id: 4,
    scenario: '你想自学一项新技能（比如视频剪辑、数据分析）。网上的学习资源非常多，你不知道从哪里开始。',
    prompt: '你会怎么做？',
    options: [
      { text: '先想清楚学这个技能到底要做什么用——做作品集、完成作业、还是找工作。然后只学跟目标相关的内容。', role: 'pm' },
      { text: '找一套评价好的系统课程或学习路线，按顺序一步步跟着学，学完一个模块再学下一个。', role: 'project' },
      { text: '找几个做得好的案例，拆解别人怎么做的，边模仿边学，同时整理自己的理解和方法。', role: 'content' },
      { text: '直接上手做一个小项目，遇到不会的再查教程。目标是尽快做出第一个能用的东西。', role: 'ecommerce' }
    ]
  },
  {
    id: 5,
    scenario: '你要给一个不太熟但对你很重要的人（比如实习导师、帮助过你的前辈）选礼物。你不知道对方喜欢什么。',
    prompt: '你会怎么选？',
    options: [
      { text: '先旁敲侧击了解对方的日常习惯和需求——通过聊天、共同朋友、朋友圈，找到对方可能真正需要的东西。', role: 'pm' },
      { text: '设定预算和购买时间，锁定几个靠谱的礼物类别，在截止前做出决定。', role: 'project' },
      { text: '不只考虑礼物本身，还在想怎么包装、写什么卡片、什么时候送——让整个过程体现出心意。', role: 'content' },
      { text: '在预算内搜索评价最好的几款礼物，比较口碑和性价比，选最稳妥的那个。', role: 'ecommerce' }
    ]
  }
];

// ========== 4个岗位情境任务 ==========
const situationalTasks = {
  pm: {
    title: '学习App用户困惑问题',
    scenario: '一个在线学习 App 的运营团队向你反馈：很多用户在后台留言说"课程太多了，不知道该学什么"。运营团队建议开发一个"个性化课程推荐"功能。',
    question: '作为负责这个问题的同学，你会怎么处理？请说明你会如何进一步了解这个问题，以及你的解决思路。不需要画原型或写需求文档，用你自己的话描述即可。'
  },
  project: {
    title: '项目延期与责任归属',
    scenario: '你参与的一个项目原计划两周后上线。上周设计师提交了最终视觉方案，但开发团队反馈设计方案中有几个交互效果在当前技术框架下实现难度很大，需要额外两周。设计师认为开发团队在项目初期就应该提出技术限制，而不是等到现在才说。开发团队认为设计初期没有确认技术可行性就出了方案，现在返工是设计的问题。运营团队已经提前通知了用户上线时间，现在很着急。',
    question: '作为需要推动这件事解决的同学，你会怎么处理？请说明你的处理思路。不需要给出完美方案，描述你会先做什么、然后做什么，以及为什么这样排序。'
  },
  content: {
    title: '账号收藏与关注转化下降',
    scenario: '你负责一个知识分享类账号的内容运营。最近三个月，账号的曝光量（文章被看到的次数）保持稳定甚至略有增长，但收藏率和关注转化率却在持续下降。也就是说，文章还是被推送给了不少人，但留下来的人变少了。团队希望你能分析原因并提出下一步建议。',
    question: '请说明你会从哪些角度分析这个问题，以及你的下一步思路。不需要给出确切答案，描述你的分析过程和判断依据即可。'
  },
  ecommerce: {
    title: '商品转化率低问题',
    scenario: '你负责一个生活用品店铺的线上运营。最近你注意到一个问题：店铺中有一款保温杯，商品页面的访问量一直比较高，但下单转化率（访问的人中实际购买的比例）远低于店铺平均水平。也就是说，很多人点进来看，但很少有人买。',
    question: '请说明你会优先检查和优化哪些环节，以及你的判断逻辑。不需要电商专业知识，用你自己的思考方式回答即可。'
  }
};

// ========== DOM 元素 ==========
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ========== 初始化 ==========
document.addEventListener('DOMContentLoaded', () => {
  loadApiKey();
  bindEvents();
});

function bindEvents() {
  // 首页
  $('#btn-start').addEventListener('click', () => {
    if (!state.apiKey) {
      alert('请先配置 API Key（在页面"配置 API Key"区域）。\n\n访问 platform.deepseek.com 注册获取。');
      // 展开 API 配置区
      const details = document.querySelector('.api-config details');
      if (details) details.open = true;
      return;
    }
    showScreen('screen-info');
  });

  // API Key
  $('#api-key-save').addEventListener('click', saveApiKey);

  // 基础信息：选项按钮事件委托
  $('#screen-info').addEventListener('click', (e) => {
    if (!e.target.classList.contains('opt-btn')) return;
    const btn = e.target;
    const group = btn.closest('.option-group');
    const field = group.dataset.field;
    const isMulti = group.dataset.multi === 'true';
    const value = btn.dataset.value;

    if (isMulti) {
      btn.classList.toggle('selected');
      const selected = [...group.querySelectorAll('.opt-btn.selected')].map(b => b.dataset.value);
      state.userData[field] = selected;
    } else {
      group.querySelectorAll('.opt-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.userData[field] = value;
    }
    validateInfoForm();
  });

  // 基础信息下一步
  $('#btn-info-next').addEventListener('click', () => {
    initScreening();
    showScreen('screen-screening');
  });

  // 分流题：选项点击（事件委托）
  $('#screen-screening').addEventListener('click', (e) => {
    if (!e.target.classList.contains('screening-opt')) return;
    const role = e.target.dataset.role;
    const qIndex = parseInt(e.target.dataset.qIndex);

    // 高亮选中
    e.target.closest('.screening-options').querySelectorAll('.screening-opt').forEach(b => b.classList.remove('selected'));
    e.target.classList.add('selected');

    // 记录答案
    state.screeningAnswers.push({ questionIndex: qIndex, role: role });

    // 延迟进入下一题
    setTimeout(() => {
      if (qIndex + 1 < screeningQuestions.length) {
        renderScreeningQuestion(qIndex + 1);
      } else {
        // 全部分流题完成
        calculateScores();
        showScreen('screen-task');
      }
    }, 300);
  });

  // 情境任务：字数统计
  $('#task-response').addEventListener('input', () => {
    const len = $('#task-response').value.length;
    $('#char-count').textContent = len;
    const countEl = $('.char-count');
    if (len >= 150) {
      countEl.classList.add('enough');
    } else {
      countEl.classList.remove('enough');
    }
    $('#btn-task-submit').disabled = len < 50;
  });

  // 提交任务
  $('#btn-task-submit').addEventListener('click', submitTask);

  // 错误页按钮
  $('#btn-retry').addEventListener('click', submitTask);
  $('#btn-home').addEventListener('click', () => {
    resetAll();
    showScreen('screen-landing');
  });
}

// ========== 屏幕切换 ==========
function showScreen(id) {
  $$('.screen').forEach(s => s.classList.remove('active'));
  const screen = $(`#${id}`);
  if (screen) {
    screen.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  // 学习路线页启用桌面宽屏布局
  if (id === 'screen-roadmap') {
    document.body.classList.add('roadmap-mode');
  } else {
    document.body.classList.remove('roadmap-mode');
  }
}

// ========== API Key 管理 ==========
function saveApiKey() {
  const key = $('#api-key-input').value.trim();
  if (!key) {
    $('#api-key-status').textContent = '请输入 API Key';
    $('#api-key-status').className = '';
    return;
  }
  if (!key.startsWith('sk-')) {
    $('#api-key-status').textContent = 'API Key 格式不正确（应以 sk- 开头）';
    $('#api-key-status').className = '';
    return;
  }
  state.apiKey = key;
  localStorage.setItem('fangxiangan_api_key', key);
  $('#api-key-status').textContent = '✓ 已保存';
  $('#api-key-status').className = 'saved';
}

function loadApiKey() {
  const saved = localStorage.getItem('fangxiangan_api_key');
  if (saved) {
    state.apiKey = saved;
    $('#api-key-input').value = saved;
    $('#api-key-status').textContent = '✓ 已加载';
    $('#api-key-status').className = 'saved';
  }
}

// ========== 基础信息验证 ==========
function validateInfoForm() {
  const d = state.userData;
  const valid = d.background && d.experiences.length > 0 && d.hours && d.timeline && d.interests.length > 0;
  $('#btn-info-next').disabled = !valid;
}

// ========== 分流题渲染 ==========
function initScreening() {
  state.screeningAnswers = [];
  renderScreeningQuestion(0);
}

function renderScreeningQuestion(index) {
  const q = screeningQuestions[index];
  const progressPct = ((index + 1) / screeningQuestions.length) * 100;
  $('#screening-progress').style.width = progressPct + '%';

  // 生成圆点指示器
  let dotsHTML = '';
  for (let i = 0; i < screeningQuestions.length; i++) {
    let cls = 'screening-dot';
    if (i < index) cls += ' done';
    if (i === index) cls += ' current';
    dotsHTML += `<span class="${cls}"></span>`;
  }

  const html = `
    <div class="fade-in">
      <div class="screening-question-num">
        <span class="screening-dots">${dotsHTML}</span>
        第 ${index + 1} / ${screeningQuestions.length} 题
      </div>
      <div class="screening-scenario">${q.scenario}</div>
      <div class="screening-prompt">${q.prompt}</div>
      <div class="screening-options">
        ${shuffleArray(q.options).map((opt, i) => `
          <button class="screening-opt" data-role="${opt.role}" data-q-index="${index}">
            ${opt.text}
          </button>
        `).join('')}
      </div>
    </div>
  `;

  $('#screening-content').innerHTML = html;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ========== 分流计分与任务分配 ==========
function calculateScores() {
  const scores = { pm: 0, project: 0, content: 0, ecommerce: 0 };
  state.screeningAnswers.forEach(a => {
    if (scores[a.role] !== undefined) scores[a.role]++;
  });

  // 找到最高分
  const maxScore = Math.max(...Object.values(scores));
  const topRoles = Object.keys(scores).filter(r => scores[r] === maxScore);

  // 如果有并列，用兴趣做 tiebreaker
  if (topRoles.length > 1) {
    const interestMap = {
      '理解用户需求': 'pm',
      '推动事情完成': 'project',
      '创作分析内容': 'content',
      '优化业务数据': 'ecommerce'
    };
    for (const interest of state.userData.interests) {
      const mappedRole = interestMap[interest];
      if (mappedRole && topRoles.includes(mappedRole)) {
        state.assignedTaskType = mappedRole;
        break;
      }
    }
    // 仍无匹配则随机选第一个
    if (!state.assignedTaskType) {
      state.assignedTaskType = topRoles[0];
    }
  } else {
    state.assignedTaskType = topRoles[0];
  }

  // 保存完整得分供 AI 分析使用
  state.screeningScores = scores;
}

// ========== 情境任务渲染 ==========
function renderTask() {
  const task = situationalTasks[state.assignedTaskType];
  $('#task-scenario').innerHTML = `
    <h3>📋 ${task.title}</h3>
    <p>${task.scenario}</p>
    <p style="margin-top:12px;"><strong>${task.question}</strong></p>
  `;
  $('#task-response').value = '';
  $('#char-count').textContent = '0';
  $('#btn-task-submit').disabled = true;
  $('.char-count').classList.remove('enough');
}

// ========== 提交任务 ==========
async function submitTask() {
  state.taskResponse = $('#task-response').value.trim();
  if (state.taskResponse.length < 50) return;

  showScreen('screen-loading');
  simulateLoadingSteps();

  try {
    const result = await callAnalysisAPI();
    state.analysisResult = result;
    setTimeout(() => {
      renderResults(result);
      showScreen('screen-results');
    }, 500);
  } catch (err) {
    console.error('API 调用失败:', err);
    $('#error-message').textContent = err.message || '可能原因：网络不稳定或 API Key 无效';
    showScreen('screen-error');
  }
}

// ========== 加载动画 ==========
function simulateLoadingSteps() {
  const steps = ['loading-step-1', 'loading-step-2', 'loading-step-3', 'loading-step-4'];
  steps.forEach((id, i) => {
    const el = $('#' + id);
    el.className = 'loading-step pending';
    setTimeout(() => {
      const prevSteps = steps.slice(0, i);
      prevSteps.forEach(s => { $('#' + s).className = 'loading-step done'; });
      el.className = 'loading-step active';
    }, 800 + i * 1000);
  });
  // 4秒后全部完成
  setTimeout(() => {
    steps.forEach(s => { $('#' + s).className = 'loading-step done'; });
  }, 4500);
}

// ========== API 调用 1：分析 ==========
async function callAnalysisAPI() {
  const scores = state.screeningScores;

  const systemPrompt = `你是一位职业倾向分析助手。你的任务不是评判回答的"好坏"，而是分析用户在回答一个工作情境问题时体现出的思考方式，并据此判断其思维习惯更接近哪种岗位。

重要原则：
1. 你不是在打分，你是在观察思考方式。
2. 你必须引用用户原话中的具体表述作为证据。没有证据不要强行判断。
3. 每个岗位推荐都必须包含"适合的理由"和"可能不适合的地方"。
4. 不要使用"逻辑清晰""思维缜密"等空泛评价，要具体说明用户在做什么。
5. 你的分析结果是帮助用户缩小方向的参考，不是科学诊断。表述中要体现这一点。
6. 如果用户的回答较短（少于100字），分析应相应保守，降低置信度。

输出必须是一个严格的JSON对象，格式如下：
{
  "thinking_evidence": [
    {"quote": "用户原话引用", "analysis": "这个表现说明什么，为什么与某个岗位的思维方式相关"}
  ],
  "primary_recommendation": {
    "role": "产品经理",
    "match_reasons": ["理由1，引用用户具体表现", "理由2", "理由3"],
    "ability_gaps": ["缺口1", "缺口2"],
    "potential_mismatch": "这个岗位可能不适合你的地方...",
    "confidence": "中",
    "confidence_note": "基于1个情境任务和5道分流题的分析，结果用于缩小方向参考，不能替代真实工作体验。"
  },
  "alternative_recommendations": [
    {
      "role": "内容运营",
      "match_reasons": ["理由1"],
      "ability_gaps": ["缺口"],
      "potential_mismatch": "..."
    }
  ],
  "summary": "整体总结（80字以内，直接引用一句用户原话）"
}

注意：role字段必须是"产品经理""项目经理""内容运营""电商运营"中的一个。thinking_evidence至少包含3条引用。`;

  const userPrompt = `## 用户基本信息
- 专业背景：${state.userData.background}
- 已有经历：${state.userData.experiences.join('、')}
- 技术基础：${state.userData.tech.join('、')}
- 每周可投入时间：${state.userData.hours}
- 预计求职时间：${state.userData.timeline}
- 感兴趣的方向：${state.userData.interests.join('、')}
- 排斥的方向：${state.userData.dislikes.join('、')}

## 分流题结果
5道场景选择题的倾向分布：
- 产品经理倾向：${scores.pm}/5
- 项目经理倾向：${scores.project}/5
- 内容运营倾向：${scores.content}/5
- 电商运营倾向：${scores.ecommerce}/5

## 情境任务
用户被分配的任务类型：${ROLE_NAMES[state.assignedTaskType]}

任务描述：
${situationalTasks[state.assignedTaskType].scenario}
${situationalTasks[state.assignedTaskType].question}

用户回答：
"""
${state.taskResponse}
"""`;

  const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${state.apiKey}`
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.7,
      max_tokens: 4096
    })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error?.message || `API 请求失败 (${response.status})`);
  }

  const data = await response.json();
  const content = data.choices[0].message.content;

  // 尝试解析 JSON（处理可能的 markdown 代码块包裹）
  let jsonStr = content.trim();
  if (jsonStr.startsWith('```json')) {
    jsonStr = jsonStr.replace(/```json\s*/, '').replace(/```\s*$/, '');
  } else if (jsonStr.startsWith('```')) {
    jsonStr = jsonStr.replace(/```\s*/, '').replace(/```\s*$/, '');
  }

  try {
    return JSON.parse(jsonStr);
  } catch (parseErr) {
    console.error('JSON 解析失败，原始内容:', content);
    // 尝试提取 JSON 部分
    const match = jsonStr.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new Error('AI 返回格式异常，请重试');
  }
}

// ========== 结果页渲染 ==========
function renderResults(result) {
  const primary = result.primary_recommendation;
  const alternatives = result.alternative_recommendations || [];
  const evidence = result.thinking_evidence || [];

  // 思考证据
  let evidenceHTML = '';
  evidence.forEach(e => {
    evidenceHTML += `
      <div class="thinking-card">
        <div class="quote">💬 "${escapeHTML(e.quote)}"</div>
        <div class="analysis">${escapeHTML(e.analysis)}</div>
      </div>
    `;
  });

  // 备选
  let altHTML = '';
  alternatives.forEach(alt => {
    altHTML += `
      <div class="alt-rec">
        <div class="alt-role">📋 备选：${escapeHTML(alt.role)}</div>
        <div class="alt-reason">
          ${alt.match_reasons ? alt.match_reasons.map(r => '• ' + escapeHTML(r)).join('<br>') : ''}
          ${alt.ability_gaps && alt.ability_gaps.length > 0 ? '<br><br><strong>能力缺口：</strong>' + alt.ability_gaps.map(g => escapeHTML(g)).join('、') : ''}
          ${alt.potential_mismatch ? '<br><br><strong>注意：</strong>' + escapeHTML(alt.potential_mismatch) : ''}
        </div>
      </div>
    `;
  });

  // 能力缺口
  let gapsHTML = '';
  if (primary.ability_gaps) {
    gapsHTML = primary.ability_gaps.map(g => `<li>${escapeHTML(g)}</li>`).join('');
  }

  const html = `
    <div class="fade-in">
      <div class="results-header">
        <div class="icon">🎯</div>
        <h2>你的方向感报告</h2>
        <p class="subtitle">基于你的情境任务回答生成</p>
      </div>

      <!-- 思考过程 -->
      <div class="thinking-section">
        <h3>🧠 你的思考过程</h3>
        ${evidenceHTML || '<p style="color:var(--text-muted)">分析中...</p>'}
      </div>

      <!-- 主推荐 -->
      <div class="primary-rec">
        <div class="rec-badge">★ 主推荐</div>
        <div class="rec-role">${escapeHTML(primary.role)}</div>
        <div class="rec-role-en">${escapeHTML(ROLE_NAMES_EN[getRoleKey(primary.role)] || '')}</div>

        <div class="rec-section">
          <h5>✅ 为什么匹配</h5>
          <ul>${(primary.match_reasons || []).map(r => `<li>${escapeHTML(r)}</li>`).join('')}</ul>
        </div>

        ${primary.ability_gaps && primary.ability_gaps.length > 0 ? `
        <div class="rec-section">
          <h5>⚠️ 当前能力缺口</h5>
          <ul>${gapsHTML}</ul>
        </div>` : ''}

        ${primary.potential_mismatch ? `
        <div class="rec-section">
          <h5>⚠️ 可能不适合的地方</h5>
          <p style="font-size:14px;color:var(--text-secondary);margin-left:18px;">${escapeHTML(primary.potential_mismatch)}</p>
        </div>` : ''}

        <div class="rec-section">
          <h5>推荐置信度</h5>
          <span class="confidence-badge medium">🟡 ${escapeHTML(primary.confidence || '中等')}</span>
          <p style="font-size:13px;color:var(--text-muted);margin-top:6px;">${escapeHTML(primary.confidence_note || '')}</p>
        </div>
      </div>

      <!-- 备选 -->
      ${altHTML}

      <!-- 总结 -->
      ${result.summary ? `
      <div class="results-disclaimer">
        <h5>📊 总结</h5>
        <p>${escapeHTML(result.summary)}</p>
      </div>` : ''}

      <!-- 说明 -->
      <div class="results-disclaimer">
        <h5>📊 关于这个结果</h5>
        <p>这个分析来自 AI 对你情境任务回答的观察，结合了你在 5 道场景选择题中的选择倾向。它不是科学诊断，作用是帮你缩小方向。建议把这个结果当成一个假设，用接下来的学习任务去验证它。</p>
      </div>

      <!-- 选岗 -->
      <div class="role-selection">
        <h3>选择一个方向，查看学习路线：</h3>
        <label class="role-option" data-role="${escapeHTML(primary.role)}">
          <input type="radio" name="selected-role" value="${escapeHTML(primary.role)}" checked>
          ${escapeHTML(primary.role)}<span class="badge primary">主推荐</span>
        </label>
        ${alternatives.map(alt => `
        <label class="role-option" data-role="${escapeHTML(alt.role)}">
          <input type="radio" name="selected-role" value="${escapeHTML(alt.role)}">
          ${escapeHTML(alt.role)}<span class="badge alt">备选</span>
        </label>
        `).join('')}
        <label class="role-option" data-role="retry">
          <input type="radio" name="selected-role" value="retry">
          我想重新测试
        </label>
      </div>

      <button id="btn-to-roadmap" class="btn-primary" style="margin-top:20px;">查看学习路线 →</button>
    </div>
  `;

  $('#results-content').innerHTML = html;

  // 绑定事件
  $('#btn-to-roadmap').addEventListener('click', () => {
    const selected = document.querySelector('input[name="selected-role"]:checked');
    if (!selected) return;
    if (selected.value === 'retry') {
      if (confirm('确定要重新测试吗？当前结果将被清除。')) {
        resetAll();
        showScreen('screen-landing');
      }
      return;
    }
    state.selectedRole = selected.value;
    showScreen('screen-loading');
    simulateLoadingSteps();
    generateRoadmap();
  });
}

// ========== API 调用 2：学习路线 ==========
async function generateRoadmap() {
  // 先用简单的客户端逻辑生成路线，因为第二次 API 调用可能增加成本
  // MVP 可用客户端模板 + API 可选
  try {
    const roadmapHTML = generateRoadmapClient();
    setTimeout(() => {
      $('#roadmap-content').innerHTML = roadmapHTML;
      showScreen('screen-roadmap');
      bindRoadmapEvents();
    }, 1500);
  } catch (err) {
    console.error('路线生成失败:', err);
    $('#roadmap-content').innerHTML = generateRoadmapClient(); // fallback
    showScreen('screen-roadmap');
    bindRoadmapEvents();
  }
}

function generateRoadmapClient() {
  const role = state.selectedRole;
  const hours = state.userData.hours;
  const timeline = state.userData.timeline;

  // 阶段数
  let phaseCount;
  if (timeline.includes('1个月内')) phaseCount = 2;
  else if (timeline.includes('1-3个月')) phaseCount = 3;
  else if (timeline.includes('3-6个月')) phaseCount = 3;
  else phaseCount = 4;

  const weeksTotal = phaseCount * 2;
  const roadmapTemplates = getRoadmapTemplate(role, hours, phaseCount);
  const gaps = state.analysisResult?.primary_recommendation?.ability_gaps || [];

  // 时间线标签
  const timelineLabels = getTimelineLabels(role, phaseCount);

  return `
    <div class="rp-page fade-in">
      <!-- Hero -->
      <div class="rp-hero">
        <div class="rp-hero-left">
          <span class="rp-back-link" onclick="showScreen('screen-results');window.scrollTo({top:0,behavior:'smooth'});">← 返回结果</span>
          <div class="rp-hero-label">个性化职业成长方案</div>
          <h1 class="rp-hero-title">${escapeHTML(role)}学习路线</h1>
          <p class="rp-hero-subtitle">用 ${weeksTotal} 周完成岗位认知、实战验证和求职准备</p>
          <div class="rp-hero-meta">
            <span>每周投入 <strong>${escapeHTML(hours)}</strong></span>
            <span>目标 <strong>${escapeHTML(timeline)} 后求职</strong></span>
          </div>
        </div>
        <div class="rp-hero-right">
          <div class="rp-stat-card">
            <div class="rp-stat-number">${weeksTotal}</div>
            <div class="rp-stat-label">周计划</div>
          </div>
          <div class="rp-stat-card">
            <div class="rp-stat-number">${weeksTotal}</div>
            <div class="rp-stat-label">核心任务</div>
          </div>
          <div class="rp-stat-card">
            <div class="rp-stat-number">2</div>
            <div class="rp-stat-label">作品产出</div>
          </div>
          <div class="rp-stat-card">
            <div class="rp-stat-number">1</div>
            <div class="rp-stat-label">求职目标</div>
          </div>
        </div>
      </div>

      <!-- 进度时间线 -->
      <div class="rp-timeline">
        ${timelineLabels.map((label, i) => `
          <div class="rp-timeline-step">
            <div class="rp-timeline-inner">
              <div class="rp-timeline-dot ${i === 0 ? 'current' : ''}">${i + 1}</div>
              <div class="rp-timeline-label ${i === 0 ? 'current' : ''}">${escapeHTML(label)}</div>
            </div>
            ${i < timelineLabels.length - 1 ? `<div class="rp-timeline-line ${i === 0 ? 'done' : ''}"></div>` : ''}
          </div>
        `).join('')}
      </div>

      <!-- 阶段与任务 -->
      ${roadmapTemplates}

      <!-- 能力缺口 -->
      ${gaps.length > 0 ? `
      <div class="rp-info-block amber">
        <h4>能力缺口</h4>
        <p style="font-size:14px;color:#64748b;margin-bottom:8px;">根据分析，你当前需要重点补足：</p>
        <ul>${gaps.map(g => `<li>${escapeHTML(g)}</li>`).join('')}</ul>
      </div>` : ''}

      <!-- 项目推荐 -->
      ${getProjectRecommendations(role)}

      <!-- 可跳过 -->
      <div class="rp-info-block">
        <h4>可以跳过的内容</h4>
        <ul>${getSkipList(role)}</ul>
      </div>

      <!-- 作品集建议 -->
      <div class="rp-info-block blue">
        <h4>作品集转化建议</h4>
        <p>${getPortfolioAdvice(role)}</p>
      </div>

      <!-- 简历建议 -->
      <div class="rp-info-block green">
        <h4>简历转化建议</h4>
        <p>不要写"学习了${escapeHTML(role)}基础知识"。把学习路线中完成的每个小项目描述为"独立完成 XX 分析 / XX 方案"。面试官关心的不是"你学了多少"，而是"你做了什么、怎么做的、为什么这么做"。</p>
      </div>

      <!-- 项目自评 -->
      ${getProjectEvaluation()}

      <!-- 底部行动区 -->
      <div class="rp-action">
        <h3 class="rp-action-title">准备好开始了吗？</h3>
        <p class="rp-action-desc">从第一个真实任务开始，用实际产出验证自己是否适合${escapeHTML(role)}。</p>
        <div class="rp-action-buttons">
          <button class="rp-btn-primary" onclick="document.querySelector('.rp-phase')?.scrollIntoView({behavior:'smooth',block:'start'});">开始第 1 周任务</button>
          <button class="rp-btn-secondary" onclick="showScreen('screen-results');window.scrollTo({top:0,behavior:'smooth'});">返回职业结果</button>
        </div>
        <p class="rp-action-footer">建议截图保存，方便随时查看</p>
      </div>
    </div>
  `;
}

// 时间线标签
function getTimelineLabels(role, phaseCount) {
  const pmShort = ['功能分析', '用户观察', '整理作品集', '简历与面试'];
  const pmLong  = ['功能分析', '用户观察', '撰写需求文档', '绘制流程草图', '整理作品集', '简历与面试'];
  const general = ['理解岗位', '分析练习', '方案实践', '作品集整理', '简历优化', '投递准备'];

  if (role === '产品经理') {
    return phaseCount >= 3 ? pmLong : pmShort;
  }
  // 其他岗位通用
  const total = phaseCount * 2;
  return general.slice(0, total);
}

// 任务卡片组件
function taskCard(week, title, desc, details, time, output, standard, skills) {
  return `
    <div class="rp-task-card">
      <div class="rp-task-card-header">
        <span class="rp-week-badge">${week}</span>
        <span class="rp-task-title">${escapeHTML(title)}</span>
        <span class="rp-task-time">${escapeHTML(time)}</span>
      </div>
      <p class="rp-task-desc">${escapeHTML(desc)}</p>
      ${details ? `
      <button class="rp-task-details-toggle" onclick="this.nextElementSibling.classList.toggle('open');this.textContent=this.textContent.includes('查看')?'收起任务详情':'查看任务详情'">
        查看任务详情
      </button>
      <div class="rp-task-details">
        <p style="font-size:14px;color:#475569;line-height:1.7;">${escapeHTML(details)}</p>
      </div>` : ''}
      <div class="rp-task-footer">
        <div class="rp-task-field">
          <span class="rp-task-label">产出</span>
          <span class="rp-task-value">${escapeHTML(output)}</span>
        </div>
        <div class="rp-task-field">
          <span class="rp-task-label">完成标准</span>
          <span class="rp-task-value">${escapeHTML(standard)}</span>
        </div>
        <div class="rp-task-field">
          <span class="rp-task-label">核心能力</span>
          <span class="rp-task-value">${escapeHTML(skills)}</span>
        </div>
      </div>
    </div>`;
}

// 阶段模块组件
function phaseBlock(num, title, meta, taskCardsHTML) {
  return `
    <div class="rp-phase">
      <div class="rp-phase-header">
        <span class="rp-phase-number">0${num}</span>
        <span class="rp-phase-title">${escapeHTML(title)}</span>
        <span class="rp-phase-meta">${escapeHTML(meta)}</span>
      </div>
      <div class="rp-phase-divider"></div>
      <div class="rp-task-grid">
        ${taskCardsHTML}
      </div>
    </div>`;
}

function getRoadmapTemplate(role, hours, phases) {
  const tc = taskCard; // alias for brevity

  const templates = {
    '产品经理': `
      ${phaseBlock(1, '建立产品感知', '第 1–2 周 · 理解产品、用户与需求', `
        ${tc(1, '功能分析练习',
          '选择一个常用 App，围绕用户场景、核心问题和改进空间，完成一次基础功能分析。',
          '操作步骤：① 选一个你常用的 App，挑一个具体功能（如微信读书的笔记导出）；② 描述这个功能当前解决什么问题、谁在用、使用场景是什么；③ 分析哪里做得好、哪里可以改进，并说明你的改进理由。花 10 分钟搜索"产品经理 需求分析 入门"了解基本分析方法，然后开始。',
          '3–4 小时',
          '1000 字功能分析文档',
          '包含用户场景、问题诊断和改进建议，且有明确的改进理由',
          '需求分析、产品判断、用户场景思维')}
        ${tc(2, '用户观察',
          '找 3 个人实际使用你上周分析的功能，观察他们的行为并记录发现。',
          '操作步骤：① 找 3 个朋友（最好背景不同），让他们用你分析的那个功能；② 不说话，不引导，纯观察——他们哪里卡住了、哪里困惑了、做了哪些你没想到的操作；③ 记录至少 2 个你之前没意识到的用户行为，并分析原因。',
          '2–3 小时',
          '用户观察记录 + 1 个关键发现',
          '记录了至少 2 个你之前没意识到的用户行为，并能分析原因',
          '用户研究、观察分析、共情能力')}
      `)}

      ${phases >= 3 ? phaseBlock(2, '实践产品方法', '第 3–4 周 · 用标准方法做一个完整练习', `
        ${tc(3, '撰写需求文档',
          '基于前两周的发现，写一份简易需求文档，描述改进目标和方案。',
          '操作步骤：① 基于前两周的功能分析和用户观察，确定你要改什么；② 写一份简易需求文档（2-3 页），包含用户场景描述、问题定义、解决思路、成功标准；③ 参考 PRD 格式但不需要完整 PRD，重点是逻辑清晰而非格式规范。',
          '4–5 小时',
          '简易需求文档（2-3 页）',
          '包含用户场景、问题定义、解决思路和成功标准',
          '文档撰写、方案设计、逻辑表达')}
        ${tc(4, '绘制流程草图',
          '画一个简单的页面流程或草图，让别人能理解用户如何操作。',
          '操作步骤：① 用手绘、PPT、墨刀或 Figma 免费版画出你改进后的功能流程；② 让另一个人看你的草图，观察他能否理解用户的操作路径；③ 根据反馈迭代一版。',
          '3–4 小时',
          '功能流程图或页面草图',
          '能向别人解释清楚用户的操作流程和核心交互',
          '原型设计、交互思维、沟通表达')}
      `) : ''}

      ${phaseBlock(phases >= 3 ? 3 : 2, '作品集与求职准备', `第${phases >= 3 ? '5–6' : '3–4'}周 · 把前面的工作转化为求职材料`, `
        ${tc(phases >= 3 ? 5 : 3, '整理作品集',
          '把前面所有产出整理成一份 PDF 作品集，每页讲述一个完整的分析故事。',
          '操作步骤：① 收集前几周的所有产出（分析文档、观察记录、需求文档、流程图）；② 每页安排：项目背景 → 你的分析过程 → 你的方案 → 你的反思；③ 控制在 3-5 页，简洁有力，导出为 PDF。',
          '4–5 小时',
          'PDF 作品集（3-5 页）',
          '每页包含完整的"背景→分析→方案→反思"闭环',
          '作品整理、项目表达、叙事能力')}
        ${tc(phases >= 3 ? 6 : 4, '修改简历并开始投递',
          '针对目标岗位修改简历，将作品集项目转化为简历中的项目经历。',
          '操作步骤：① 将作品集中的项目用 STAR 法则写成简历项目经历；② 明确列出 5-10 个目标公司和岗位；③ 针对每个岗位微调简历侧重点；④ 开始投递并记录反馈。',
          '5–6 小时',
          '更新后的简历 + 投递清单',
          '简历中的项目经历引用了作品集中的具体案例，列出明确的目标岗位',
          '简历优化、求职策略、自我营销')}
      `)}
    `,

    '项目经理': `
      ${phaseBlock(1, '理解项目管理', '第 1–2 周 · 从复盘到规划', `
        ${tc(1, '拆解一个真实项目',
          '选一个你参与过的项目，用时间线方式还原全过程，分析关键节点和意外。',
          '操作步骤：① 选一个项目（课程项目、社团活动、实习均可）；② 用时间线还原：什么时候开始、有哪些关键节点、谁负责什么、哪里出现了延期或意外、怎么解决的；③ 不是写总结报告，而是还原"发生了什么"，标注你做得好和可以改进的地方。',
          '3–4 小时',
          '项目时间线复盘（1000 字）',
          '标注了至少 3 个关键节点和 2 个改进点，有具体的时间线和分工描述',
          '复盘分析、流程梳理、问题诊断')}
        ${tc(2, '模拟项目计划',
          '假设要组织一场线下活动，写出完整的项目计划书。',
          '操作步骤：① 设定场景：4 周内组织一场 50 人的线下分享活动；② 写出项目目标、关键里程碑、人员分工、风险预案、沟通计划；③ 用表格或列表呈现，不需要专业模板。',
          '3–4 小时',
          '活动项目计划书',
          '包含目标、里程碑、分工、风险和沟通计划五个要素',
          '项目规划、风险预判、资源协调')}
      `)}
      ${phaseBlock(2, '工具与求职', '第 3–4 周 · 工具化呈现 + 投递准备', `
        ${tc(3, '学习基础工具并整理作品',
          '用项目管理工具重新组织前两周的产出，形成可视化作品集。',
          '操作步骤：① 了解 Trello / Notion / 飞书多维表格的基本用法（选一个即可）；② 把你第 1-2 周的复盘和计划用工具重新组织成看板或甘特图；③ 截图或导出，整理成作品集。',
          '4–5 小时',
          '工具化项目计划 + 作品集',
          '用至少一个工具呈现了项目计划，能向别人展示和讲解',
          '工具应用、可视化呈现、文档整理')}
        ${tc(4, '修改简历并投递',
          '针对项目经理相关岗位修改简历，提炼项目经历。',
          '操作步骤：① 将项目复盘和计划书用 STAR 法则写入简历；② 在项目描述中强调"在 X 时间内协调 Y 人完成 Z 目标"；③ 列出目标公司和岗位，开始投递。',
          '4–5 小时',
          '更新后的简历 + 投递清单',
          '简历中的项目经历有明确的时间、规模和成果描述',
          '简历优化、成果量化、求职策略')}
      `)}
    `,

    '内容运营': `
      ${phaseBlock(1, '建立内容感知', '第 1–2 周 · 分析他人 + 动手创作', `
        ${tc(1, '内容分析练习',
          '选 3 个你常看的账号，系统分析它们的内容策略和数据表现。',
          '操作步骤：① 选 3 个你常看的公众号 / 小红书账号 / B 站 UP 主；② 分析它们最近 10 篇内容的选题方向、标题风格、内容结构、互动数据；③ 找出哪类内容表现最好，尝试解释为什么，形成分析报告。',
          '4–5 小时',
          '内容分析报告（含数据对比表格）',
          '包含选题分类、标题公式提取和数据对比分析',
          '内容分析、数据提取、策略归纳')}
        ${tc(2, '动手做内容',
          '基于分析结果，选择一个平台，自己创作并发布内容。',
          '操作步骤：① 选择小红书 / 公众号 / 知乎中的一个平台；② 基于上周的分析，自己创作并发布 2-3 条内容；③ 记录每条内容的选题思路、制作过程和发布后的数据。即使数据不好看，复盘本身就是有价值的产出。',
          '4–6 小时',
          '2-3 条已发布内容 + 内容复盘记录',
          '每条内容都有选题说明和数据追踪，并做了初步复盘',
          '内容创作、选题策划、数据追踪')}
      `)}
      ${phaseBlock(2, '策略与求职', '第 3–4 周 · 策略方案 + 作品集', `
        ${tc(3, '制定内容策略',
          '为一个知识类账号写一份月度内容策略方案。',
          '操作步骤：① 假设你负责一个知识类账号的内容；② 写出目标受众、内容定位、选题规划（至少 8 个选题）、发布节奏、互动策略、效果衡量指标；③ 参考你第 1 周的分析框架来支撑你的策略。',
          '4–5 小时',
          '内容策略方案（3-5 页）',
          '包含受众定位、选题规划、发布节奏和效果指标',
          '策略规划、受众分析、系统性思维')}
        ${tc(4, '作品集 + 简历',
          '整理所有产出为作品集，修改简历并开始投递。',
          '操作步骤：① 整理分析报告 + 自己做的内容 + 策略方案为一个作品集 PDF；② 用数据化语言描述你的内容分析和创作经历；③ 修改简历，列出目标公司和岗位，开始投递。',
          '4–5 小时',
          'PDF 作品集 + 更新简历',
          '作品集展示了"分析→创作→数据反馈→迭代"的完整闭环',
          '作品整理、数据化表达、求职策略')}
      `)}
    `,

    '电商运营': `
      ${phaseBlock(1, '理解电商运营', '第 1–2 周 · 竞品分析 + 数据拆解', `
        ${tc(1, '商品分析练习',
          '选一个品类，系统对比 5 个同类商品，找出畅销和滞销的原因。',
          '操作步骤：① 在淘宝 / 京东 / 拼多多上选一个品类（如蓝牙耳机、保温杯、瑜伽垫）；② 找 5 个同类商品，对比标题关键词、主图风格、价格定位、详情页结构、用户评价关键词；③ 找出最畅销和最不畅销的商品，分析可能的原因。',
          '4–5 小时',
          '竞品商品分析表（表格 + 发现总结）',
          '对比了至少 5 个维度的差异，并给出了畅销/滞销的原因分析',
          '竞品分析、数据对比、商业判断')}
        ${tc(2, '数据拆解练习',
          '选一个店铺或商品，基于公开信息推算运营数据。',
          '操作步骤：① 选一个你感兴趣的店铺或商品；② 尝试拆解运营数据：流量从哪里来（搜索/推荐/付费）、用户进店后可能的行为路径、转化率大致水平；③ 不需要真实后台数据，根据销量、评价数、排名变化做合理估算，重点展示你的推算逻辑。',
          '3–4 小时',
          '运营数据分析练习（含假设与推算过程）',
          '数据推算有清晰的逻辑链，标注了假设和不确定性',
          '数据分析、逻辑推算、商业敏感度')}
      `)}
      ${phaseBlock(2, '实践与求职', '第 3–4 周 · 优化方案 + 求职材料', `
        ${tc(3, '优化方案练习',
          '基于前两周分析，为一个商品提出具体优化建议。',
          '操作步骤：① 基于前两周的竞品分析和数据拆解，选一个商品作为优化对象；② 从标题、主图、详情页、定价四个维度逐一提出优化建议；③ 每项建议说明预期效果和验证方式。',
          '4–5 小时',
          '商品优化方案（含优化前后对比）',
          '从标题、主图、详情页、定价四个维度给出了具体优化建议',
          '运营优化、方案设计、效果预估')}
        ${tc(4, '作品集 + 简历',
          '整理所有产出为作品集，修改简历并开始投递。',
          '操作步骤：① 整理竞品分析表 + 数据拆解练习 + 优化方案为作品集 PDF；② 用数据化语言描述你的分析过程和优化建议，突出"基于数据分析提出优化建议，预期带来 X% 的提升"；③ 修改简历，列出目标电商公司和岗位，开始投递。',
          '5–6 小时',
          'PDF 作品集 + 更新简历 + 投递清单',
          '作品集展示了从数据到决策的完整思路，简历中有量化成果',
          '作品整理、数据化表达、求职策略')}
      `)}
    `
  };

  return templates[role] || '';
}

function getSkipList(role) {
  const lists = {
    '产品经理': '<li>Axure 等原型工具的系统学习（先用纸笔或 PPT 替代）</li><li>SQL 深入（基础查询够用即可，入职后补）</li><li>完整 PRD 模板记忆（先写自己的简化版）</li><li>敏捷开发理论（入职后边做边学）</li>',
    '项目经理': '<li>PMP 认证（入门阶段不需要，太贵且不实用）</li><li>项目管理软件全功能学习（会用看板和甘特图即可）</li><li>敏捷/Scrum 理论深入研究（知道基本概念即可）</li>',
    '内容运营': '<li>PS/PR/AE 等专业工具（先用 Canva/剪映替代）</li><li>SEO/SEM 深入（先聚焦内容本身）</li><li>所有平台都学（先精通一个平台）</li>',
    '电商运营': '<li>直通车/钻展等付费推广工具（先理解免费流量逻辑）</li><li>完整电商数据分析课程（先用 Excel 做基础分析）</li><li>供应链管理知识（入门阶段不需要）</li>'
  };
  return lists[role] || '<li>暂无</li>';
}

function getPortfolioAdvice(role) {
  const advices = {
    '产品经理': '第 1-2 周的功能分析和用户观察记录，经过第 3 周的整理和补充，可以直接作为作品集的第一个项目。在标题写"独立完成的用户需求分析与功能改进方案"，不要写"学习作业"。',
    '项目经理': '第 1 周的项目复盘和第 2 周的活动计划书，展示了你对项目流程的理解和组织能力。在作品集中强调"在 X 时间内协调 Y 人完成 Z 目标"。',
    '内容运营': '你的内容分析报告和实际发布的内容及其数据，是最有力的作品。在作品集中展示"分析 → 创作 → 数据反馈 → 迭代"的完整闭环。',
    '电商运营': '你的竞品分析表、数据拆解练习和优化方案，展示了从数据到决策的完整思路。在作品集中强调"基于数据分析提出优化建议，预期带来 X% 的提升"。'
  };
  return advices[role] || '';
}

// ========== 项目推荐（基于联网搜索的真实可执行项目） ==========
function getProjectRecommendations(role) {
  const projects = {
    '产品经理': [
      {
        name: 'App 功能拆解与改进方案',
        steps: '选一个你常用的 App（如微信读书、豆瓣、小红书），挑一个功能（如"读书笔记导出"），完成：① 描述这个功能当前的使用场景和用户流程；② 找 5 个真实用户聊他们对这个功能的感受；③ 写一份改进方案，包含问题定义、用户反馈引用、优化建议、优先级判断。',
        skills: '需求分析、用户访谈、功能设计、优先级排序',
        resume: '独立完成 XX App 的 XX 功能优化分析，访谈 5 名用户，输出需求分析报告和改进方案，覆盖用户场景、问题诊断、功能建议和优先级评估。',
        time: '2 周',
        source: '参考来源：知乎"产品经理作品集怎么做"、人人都是产品经理社区'
      },
      {
        name: 'AI 工具体验评测报告',
        steps: '选 3 款 AI 工具（如 ChatGPT、Kimi、豆包），设定一个真实使用场景（如"帮一个考研学生制定复习计划"），用同一场景测试 3 款工具。记录：① 每款工具的回答质量、交互体验、功能差异；② 整理成对比分析表；③ 从产品经理视角提出每款工具的改进建议。',
        skills: '竞品分析、AI 产品理解、用户体验评估、横向对比方法论',
        resume: '完成 3 款主流 AI 工具的横向对比评测，从用户场景出发，输出竞品分析报告和 5 条产品改进建议。',
        time: '1-2 周',
        source: '参考来源：各 AI 产品官网、少数派/36氪 AI 产品评测文章'
      }
    ],
    '项目经理': [
      {
        name: '真实活动全流程模拟',
        steps: '假设你要在 4 周内组织一场 30 人的线下分享活动。完成：① 项目章程（目标、范围、关键干系人）；② WBS 分解（把所有要做的事拆到 2 小时可执行的粒度）；③ 时间线 + 里程碑 + 风险登记表；④ 如果你有社团资源，真的办一场，记录实际 vs 计划的差异。',
        skills: '项目计划、WBS 分解、风险管理、干系人沟通、复盘总结',
        resume: '策划并模拟执行一场 30 人线下活动项目，输出项目章程、WBS 分解、甘特图和风险预案，展示完整的项目规划和风险管理能力。',
        time: '2-3 周',
        source: '参考来源：PMI 项目管理知识体系入门、Notion 项目模板'
      },
      {
        name: '日常流程优化方案',
        steps: '选一个你日常遇到的低效流程（如小组作业协作混乱、社团报销周期长、宿舍公共物品管理乱）。完成：① 画出当前流程图，标注每个环节的耗时和痛点；② 设计优化后的流程；③ 估算优化后节省的时间和减少的出错次数；④ 如果可能，实际推行并记录结果。',
        skills: '流程分析、痛点诊断、方案设计、量化评估',
        resume: '针对 XX 场景的流程痛点进行分析优化，通过流程重构将 XX 环节效率提升 X%，形成可复用的流程优化模板。',
        time: '1-2 周',
        source: '参考来源：精益方法论入门、"流程优化"相关知乎话题'
      }
    ],
    '内容运营': [
      {
        name: '个人账号从零启动实验',
        steps: '选一个平台（小红书或公众号），确定一个细分方向（如"文科生求职"、"二手书分享"），用 14 天执行：① 发布 6-8 条内容，记录每条的数据（曝光、点击、互动）；② 第 7 天和第 14 天各做一次复盘；③ 形成一份包含选题策略、数据变化、迭代决策的完整报告。即使数据不好看，复盘过程本身就是有价值的作品。',
        skills: '选题策划、内容制作、数据追踪、复盘迭代、平台理解',
        resume: '独立运营 XX 平台账号 14 天，发布 X 条内容，累计曝光 X，通过数据复盘迭代将互动率从 X% 提升至 Y%，形成一份完整的运营复盘报告。',
        time: '2 周',
        source: '参考来源：小红书创作学院、"新媒体运营从零开始"系列教程'
      },
      {
        name: '对标账号内容策略拆解',
        steps: '选 3 个同一领域的优质账号（如 3 个职场类小红书博主），系统分析他们最近 15 条内容：① 选题类型分类（干货/故事/观点/热点）；② 标题公式提取；③ 封面风格归纳；④ 数据表现对比（点赞、收藏、评论比例）；⑤ 输出一份"如果我做这个领域，我会怎么差异化"的策略建议。',
        skills: '竞品内容分析、选题方法论、数据对比、策略制定',
        resume: '系统拆解 3 个 XX 领域头部账号的内容策略，分析 45 条内容样本，提炼出可复用的选题框架和差异化定位建议。',
        time: '1-2 周',
        source: '参考来源：新榜、千瓜数据（免费版）、小红书搜索"账号拆解"'
      }
    ],
    '电商运营': [
      {
        name: '闲鱼从零卖出一件商品',
        steps: '在闲鱼上架并实际卖出一件商品（可以是你的闲置物品）。完整记录：① 商品拍照和描述优化过程（至少迭代 2 版）；② 定价策略（搜索同类商品，确定合理价格）；③ 标题关键词测试（尝试不同关键词组合，观察曝光变化）；④ 与买家的沟通记录和成交话术复盘。如果一周没卖出，分析原因并调整策略。',
        skills: '商品上架优化、定价策略、关键词优化、转化话术、实操执行',
        resume: '在闲鱼平台完成商品从选品、上架优化到成交的完整闭环，通过标题关键词优化和描述迭代将商品曝光从 X 提升至 Y，成功转化首单。',
        time: '1-2 周',
        source: '参考来源：闲鱼官方商家教程、小红书"闲鱼运营"经验帖'
      },
      {
        name: '品类竞品对比与优化建议',
        steps: '在淘宝/京东选一个品类（如保温杯、蓝牙耳机、瑜伽垫），找 5 个同类商品：① 对比标题关键词策略；② 对比主图和详情页结构；③ 对比价格带和促销策略；④ 分析用户评价中的高频关键词（好评在夸什么、差评在骂什么）；⑤ 选其中一个商品，从主图、标题、详情页、定价四个维度给出具体优化建议，并估算预期效果。',
        skills: '竞品分析、数据提取、用户评价分析、运营优化方案',
        resume: '完成 XX 品类 5 款商品的竞品对比分析，通过评价关键词挖掘和页面结构对比，输出包含主图/标题/详情页/定价四维度的优化方案。',
        time: '2 周',
        source: '参考来源：淘宝生意参谋（免费版）、电商运营相关知乎话题'
      }
    ]
  };

  const list = projects[role] || [];
  if (list.length === 0) return '';

  return `
    <div class="rp-phase" style="margin-top:8px;">
      <div class="rp-phase-header">
        <span class="rp-phase-number">★</span>
        <span class="rp-phase-title">推荐实战项目</span>
        <span class="rp-phase-meta">可立即开始，做完能放进作品集</span>
      </div>
      <div class="rp-phase-divider"></div>
      <p style="font-size:14px;color:#64748b;margin-bottom:24px;">以下项目来自真实招聘需求和成功求职者经验，每个项目完成后都可以直接写入简历。</p>
      ${list.map((p, i) => `
        <div class="rp-project-card">
          <h4><span class="rp-project-num">${i + 1}</span> ${escapeHTML(p.name)}</h4>
          <div class="rp-project-steps"><strong>怎么做：</strong>${escapeHTML(p.steps)}</div>
          <div class="rp-project-meta">
            <span><strong>体现能力</strong> ${escapeHTML(p.skills)}</span>
            <span><strong>预计耗时</strong> ${escapeHTML(p.time)}</span>
          </div>
          <div class="rp-project-meta" style="border-top:none;padding-top:0;">
            <span><strong>简历写法</strong> <em style="color:#2563eb;">${escapeHTML(p.resume)}</em></span>
          </div>
          <div class="rp-project-source">${escapeHTML(p.source)}</div>
        </div>
      `).join('')}
    </div>
  `;
}

// ========== 项目成果自评 ==========
function getProjectEvaluation() {
  return `
    <div class="rp-phase" style="margin-top:8px;">
      <div class="rp-phase-header">
        <span class="rp-phase-number">✓</span>
        <span class="rp-phase-title">项目成果自评清单</span>
        <span class="rp-phase-meta">做完后逐条检查，满足 4 条以上即可放入简历</span>
      </div>
      <div class="rp-phase-divider"></div>
      <p style="font-size:14px;color:#64748b;margin-bottom:20px;">满足 <strong>4 条以上</strong>可放入简历，满足 <strong>6 条以上</strong>含金量较高。</p>
      <div class="rp-info-block">
        <div class="rp-eval-list">
          ${[
            { text: '<strong>有明确的问题或目标：</strong>项目的出发点是解决一个具体问题，而不是"为了练习而练习"。能在 3 句话内向别人说清楚"我做了什么、为什么做"。' },
            { text: '<strong>有真实用户或数据参与：</strong>你可能访谈了用户、观察了用户行为、收集了真实数据、或基于公开数据做了分析。不是只靠自己的猜测。' },
            { text: '<strong>展示了分析过程：</strong>你能说清楚从 A 到 B 到 C 的推导过程，而不只是"我觉得应该这样做"。' },
            { text: '<strong>有具体产出物：</strong>你手边有一个可以给别人看的文件（文档、表格、截图、链接），不是只存在于你脑子里的经验。' },
            { text: '<strong>有反思和改进：</strong>你能说出"做完之后我发现 XX 地方可以做得更好，下次会怎么做"。面试官喜欢听到这句话。' },
            { text: '<strong>和岗位相关：</strong>项目展示了目标岗位需要的某项具体能力（如需求分析、内容策划、数据分析），不是泛泛的综合能力展示。' },
            { text: '<strong>你可以自信地讨论它：</strong>如果有人追问细节（"你为什么选这个用户群体？""你怎么判断改进是有效的？"），你能回答，不会被问住。' }
          ].map((item) => `
            <label class="rp-eval-item">
              <input type="checkbox" class="eval-check">
              <span>${item.text}</span>
            </label>
          `).join('')}
        </div>
        <div id="eval-result" class="rp-eval-result"></div>
        <button class="rp-btn-sm" onclick="calcEvalScore()">计算自评分数</button>
      </div>
      <p style="font-size:13px;color:#94a3b8;margin-top:12px;">如果你发现某个项目只满足 2-3 条，不要扔掉。回到项目中补强缺失的维度，就能升级为高含金量项目。</p>
    </div>
  `;
}

// 项目自评计分
function calcEvalScore() {
  const checked = document.querySelectorAll('.eval-check:checked').length;
  const el = document.getElementById('eval-result');
  let cls, text;
  if (checked >= 6) {
    cls = 'great';
    text = `你勾选了 <strong>${checked}/7</strong> 条 — 含金量较高，可以直接写入简历，面试时主动展示。`;
  } else if (checked >= 4) {
    cls = 'ok';
    text = `你勾选了 <strong>${checked}/7</strong> 条 — 基本合格，可以放入简历。建议补强未达标的维度后再做一次自评。`;
  } else {
    cls = 'weak';
    text = `你勾选了 <strong>${checked}/7</strong> 条 — 还需要加强。对照未勾选的条目，补充用户数据、分析过程或具体产出后再评估。`;
  }
  el.className = 'rp-eval-result show ' + cls;
  el.innerHTML = '<strong>自评结果：</strong>' + text;
}

function bindRoadmapEvents() {
  const backLink = document.querySelector('.rp-back-link') || document.querySelector('.roadmap-header .back-link');
  if (backLink) {
    backLink.addEventListener('click', (e) => {
      e.preventDefault();
      showScreen('screen-results');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
}

// ========== 工具函数 ==========
function shuffleArray(arr) {
  // Fisher-Yates 洗牌算法
  const shuffled = [...arr];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function getRoleKey(roleName) {
  const map = {
    '产品经理': 'pm',
    '项目经理': 'project',
    '内容运营': 'content',
    '电商运营': 'ecommerce'
  };
  return map[roleName] || '';
}

function escapeHTML(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function resetAll() {
  state.userData = {
    background: '',
    experiences: [],
    tech: [],
    hours: '',
    timeline: '',
    interests: [],
    dislikes: []
  };
  state.screeningAnswers = [];
  state.assignedTaskType = '';
  state.taskResponse = '';
  state.analysisResult = null;
  state.selectedRole = '';
  // 清除表单
  $$('.opt-btn').forEach(b => b.classList.remove('selected'));
  $('#task-response').value = '';
  $('#char-count').textContent = '0';
  $('#btn-task-submit').disabled = true;
  $('#btn-info-next').disabled = true;
}

// ========== 监听 showScreen 中的 task 页面渲染 ==========
const originalShowScreen = showScreen;
showScreen = function(id) {
  originalShowScreen(id);
  if (id === 'screen-task') {
    renderTask();
  }
};
