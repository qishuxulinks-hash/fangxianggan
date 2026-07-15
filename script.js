/* ===== 方向感 — 主逻辑 ===== */

// ========== 全局状态 ==========
const state = {
  apiKey: '', // deprecated: 现在由后端代理管理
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

// ========== 岗位能力模型（v1.0） ==========
const COMPETENCY_MODELS = {
  pm: {
    role: '产品经理', version: 'v1.0',
    core_tasks: ['定义产品需求和用户场景','设计功能流程和交互逻辑','排定需求优先级','协调设计、开发、运营推进产品迭代','分析产品数据并调整方案'],
    dimensions: [
      { name:'问题定义', weight:0.20, desc:'面对模糊需求时，优先搞清楚真正要解决的问题是什么', observables:['接到需求时追问用户场景和动机','能区分用户说的和用户真正需要的','用具体例子描述问题'], antisignals:['直接接受需求方给出的方案不追问背景','跳过问题分析直接讨论功能实现'] },
      { name:'用户视角', weight:0.18, desc:'从用户的角度理解问题，而不是从系统或团队角度', observables:['主动区分不同用户类型','用"用户可能会……"来表述','关注用户的情感反应和使用障碍'], antisignals:['全程从平台或业务视角出发不提及用户体验'] },
      { name:'优先级判断', weight:0.16, desc:'能在多个需求中区分什么必须做、什么可以不做', observables:['明确给出优先级排序并解释理由','区分紧急和重要','愿意对低优先级说"不"'], antisignals:['所有需求都标记为重要','无法解释为什么A比B优先'] },
      { name:'方案取舍', weight:0.14, desc:'在资源有限时做权衡，而不是试图做所有事', observables:['在预算/时间限制下做出选择','保留核心用户价值而非追求功能完整','能解释放弃什么、为什么可以放弃'], antisignals:['试图在有限资源内做所有事','方案过度复杂'] },
      { name:'数据意识', weight:0.12, desc:'知道用数据验证假设，而不是只凭直觉', observables:['主动提出需要看什么数据','区分相关性和因果性','用数据修正自己的判断'], antisignals:['全程不做任何量化判断','只看数据不理解用户'] },
      { name:'验证迭代', weight:0.10, desc:'愿意用小规模测试验证方案，根据反馈调整', observables:['提出先验证再全面推广','面对新信息愿意修改原方案','关注"怎么知道做对了"'], antisignals:['方案一次成型没有验证计划','面对反面证据坚持原方案'] },
      { name:'沟通协作', weight:0.10, desc:'能清晰表达逻辑，理解不同角色的诉求', observables:['用结构化方式表达思考过程','考虑其他角色的约束','愿意解释"为什么"而不只是"是什么"'], antisignals:['只给结论不给推导过程','不考虑其他团队的立场'] }
    ],
    pressures: ['多方需求冲突时难以取舍','信息不完整时被迫做决策','方案上线后发现用户不买账'],
    entry_skills: ['能写清晰的需求描述','能用流程图表达用户操作路径','能用Excel做基础数据分析'],
    tools: ['Figma','Axure','Notion','Excel','XMind'],
    unsuitable: ['更享受执行确定性任务而非探索模糊问题','对用户故事缺乏兴趣更关注技术实现','难以在多个需求之间做取舍']
  },
  project: {
    role: '项目经理', version: 'v1.0',
    core_tasks: ['制定项目计划和里程碑','协调跨团队资源和进度','识别和管理风险','推动项目按时交付','组织项目复盘和流程改进'],
    dimensions: [
      { name:'目标拆解', weight:0.18, desc:'把模糊目标分解为可执行的任务', observables:['把大任务拆成具体步骤','明确每个步骤的负责人和截止时间'], antisignals:['停留在宏观描述不落地到具体动作'] },
      { name:'进度管理', weight:0.18, desc:'追踪项目进展，及时暴露偏差', observables:['关注关键路径和阻塞点','主动同步进度而非被动等待'], antisignals:['只关心是否完成不关心是否延期'] },
      { name:'风险识别', weight:0.16, desc:'提前预判可能的问题并准备预案', observables:['主动列出可能的风险点','为高风险项准备备选方案'], antisignals:['认为"到时候再说"'] },
      { name:'资源协调', weight:0.14, desc:'在有限资源下合理分配', observables:['评估每项任务需要什么资源','在资源不足时提出替代方案'], antisignals:['不考虑资源约束制定计划'] },
      { name:'沟通推进', weight:0.14, desc:'推动各方朝共同目标前进', observables:['主动同步信息和期望','用事实而非情绪推动讨论'], antisignals:['传递信息但不推动决策'] },
      { name:'冲突处理', weight:0.10, desc:'在利益冲突时找到平衡点', observables:['先了解各方立场再给建议','区分"解决问题"和"追究责任"'], antisignals:['回避冲突或站某一方指责另一方'] },
      { name:'交付意识', weight:0.10, desc:'对最终结果负责，不只是走流程', observables:['关注最终交付质量和时间','在遇到阻碍时主动寻求解决方案'], antisignals:['满足于"我已经通知了"而不关心结果'] }
    ],
    pressures: ['多方利益冲突难以调和','项目延期时的问责压力','信息不透明导致误判'],
    entry_skills: ['能用甘特图或看板管理任务','能写清晰的项目计划和会议纪要','能组织有效的项目同步会议'],
    tools: ['Trello','Notion','飞书','Jira','Microsoft Project'],
    unsuitable: ['不喜欢频繁沟通和跟进','对不确定性感到焦虑而无法行动','更享受独立工作而非协调他人']
  },
  content: {
    role: '内容运营', version: 'v1.0',
    core_tasks: ['制定内容策略和选题规划','创作或策划内容','分析内容数据并优化方向','理解目标受众的内容偏好','管理内容发布节奏和渠道'],
    dimensions: [
      { name:'用户洞察', weight:0.18, desc:'理解目标受众的真实需求和内容消费动机', observables:['从用户反馈中提取内容方向','区分"用户说想要的"和"用户实际消费的"'], antisignals:['只关注自己喜欢的内容不关注受众需求'] },
      { name:'内容判断', weight:0.18, desc:'评估内容质量和传播潜力', observables:['能说出什么内容好、为什么好','分析标题、结构、信息密度的具体优劣'], antisignals:['只能说出"写得不错"无法具体分析'] },
      { name:'数据敏感', weight:0.14, desc:'通过数据判断内容效果并指导优化', observables:['关注曝光到转化的完整漏斗','区分不同内容类型的数据差异'], antisignals:['只看阅读量不关注转化指标'] },
      { name:'选题规划', weight:0.14, desc:'系统性规划内容方向而非随机创作', observables:['有选题框架而非想到什么做什么','平衡不同类型内容的比例'], antisignals:['选题完全随机没有策略'] },
      { name:'内容测试', weight:0.12, desc:'用A/B测试等方法验证内容假设', observables:['愿意尝试不同风格对比效果','根据测试结果调整而非坚持直觉'], antisignals:['一次发布后就下结论','同时改动太多变量'] },
      { name:'传播意识', weight:0.12, desc:'理解内容的传播逻辑和平台规则', observables:['考虑标题、封面、发布时间的传播效果','理解不同平台的内容偏好差异'], antisignals:['认为"好内容自然会传播"不考虑分发'] },
      { name:'复盘优化', weight:0.12, desc:'系统性地从数据中学习并迭代', observables:['定期复盘内容表现','将发现转化为可执行的下一次优化'], antisignals:['发布完就结束不回头分析'] }
    ],
    pressures: ['内容效果不稳定难以归因','追热点和做深度之间的时间矛盾','创意枯竭和数据驱动的平衡'],
    entry_skills: ['能写出清晰有吸引力的标题','能分析一条内容的优劣','能用基础工具制图或编辑'],
    tools: ['Canva','剪映','微信公众号后台','小红书创作中心','新榜'],
    unsuitable: ['对文字和内容创作缺乏兴趣','追求确定性的可量化结果','不喜欢持续学习和适应平台变化']
  },
  ecommerce: {
    role: '电商运营', version: 'v1.0',
    core_tasks: ['分析商品和店铺运营数据','优化商品标题、主图、详情页','策划和执行促销活动','管理商品定价和库存策略','跟踪竞品动态和市场趋势'],
    dimensions: [
      { name:'转化意识', weight:0.18, desc:'关注从曝光到成交的每一步转化', observables:['自然拆解流量到转化的完整漏斗','关注每一步的流失原因'], antisignals:['只看GMV不看转化过程'] },
      { name:'指标分析', weight:0.16, desc:'能看懂核心运营指标并做出判断', observables:['区分访客数、转化率、客单价的关系','知道什么指标变化意味着什么问题'], antisignals:['只看绝对数字不看比例和趋势'] },
      { name:'商品理解', weight:0.14, desc:'理解商品的卖点、受众和竞争定位', observables:['能分析一个商品为什么好卖或不好卖','从用户评价中提取优化方向'], antisignals:['不了解品类和用户就开始优化'] },
      { name:'用户决策分析', weight:0.14, desc:'理解消费者从看到到购买的心理过程', observables:['分析用户在哪个环节犹豫','判断价格、信任、需求哪个是主要障碍'], antisignals:['认为"降价就能解决问题"'] },
      { name:'活动策划', weight:0.12, desc:'设计能驱动转化的促销和营销活动', observables:['活动目标明确且有衡量标准','考虑活动对利润和用户体验的影响'], antisignals:['活动设计只看热闹不看效果'] },
      { name:'流量与转化优化', weight:0.14, desc:'通过调整页面和策略提升转化效率', observables:['提出具体的标题/主图/详情页优化方案','用A/B测试验证优化效果'], antisignals:['同时改太多无法判断什么有效'] },
      { name:'实验和复盘', weight:0.12, desc:'系统性地从测试中学习', observables:['每次调整后复盘效果','能从失败测试中提取有效信息'], antisignals:['测试后不记录不复盘'] }
    ],
    pressures: ['转化率波动的归因困难','平台规则变化带来的不确定性','低价竞争压力和利润平衡'],
    entry_skills: ['能用Excel做基础数据对比','能写出有吸引力的商品标题和描述','理解基础转化漏斗概念'],
    tools: ['淘宝千牛','生意参谋','Canva','Excel','拼多多商家版'],
    unsuitable: ['不喜欢和数据打交道','追求一次做对的完美主义','对销售和转化缺乏兴趣']
  }
};

// ========== 交互式统一基础任务 ==========
const UNIFIED_TASK = {
  id: 'unified_basic_v1',
  title: '校园二手交易小程序',
  scenario: '一个校园二手交易小程序最近收到用户投诉，"东西挂上去卖不掉"。你有大约 30 分钟来分析这个问题。',
  steps: [
    {
      id: 1, type: 'multi_select', maxSelect: 3,
      question: '以下哪些信息你觉得需要优先了解？（选 3 个）',
      options: [
        { value: 'trade_data', label: '最近一个月的交易数据' },
        { value: 'complaints', label: '用户的投诉原文' },
        { value: 'competitor', label: '竞品平台的交易规则' },
        { value: 'tech', label: '平台的技术架构' },
        { value: 'behavior', label: '卖家和买家的行为差异' },
        { value: 'channel', label: '小程序的推广渠道' }
      ]
    },
    {
      id: 2, type: 'single_select',
      question: '如果只能先了解一类用户，你选谁？',
      options: [
        { value: 'sellers_no_sale', label: '发布了很多商品但没卖出去的人' },
        { value: 'browsers_no_buy', label: '来看过但从未下单的人' },
        { value: 'lapsed_buyers', label: '以前买过但最近不来了的人' },
        { value: 'new_users', label: '刚注册还没发布任何商品的人' }
      ],
      feedbackMap: {
        sellers_no_sale: { title:'卖家反馈（3条）', cards:[
          { user:'大二 · 小李', text:'我挂了 8 件衣服，照片也拍了，描述也写了，挂了一个月只有两个人问，还都是砍价的。' },
          { user:'大三 · 小周', text:'我的键盘和显示器挂了快两周了，浏览量都不过 10。可能这个平台根本没什么人用？' },
          { user:'研一 · 阿琳', text:'我不知道该定什么价。参考淘宝的价格又怕卖太贵，参考闲鱼的价格又觉得亏。' }
        ]},
        browsers_no_buy: { title:'浏览者反馈（3条）', cards:[
          { user:'大一 · 小王', text:'我经常刷，但好多商品图片看起来像垃圾堆里捡的，根本不敢买。' },
          { user:'大四 · 老张', text:'有次我看中一个台灯，问了一句"还能便宜吗"，卖家三天没回我。' },
          { user:'大三 · 小陈', text:'我想买东西，但不知道卖家靠不靠谱。万一付了钱不发货怎么办？' }
        ]},
        lapsed_buyers: { title:'流失买家反馈（3条）', cards:[
          { user:'大二 · 阿杰', text:'上学期买过几次，体验还行。但这学期发现上面全是毕业甩卖的旧东西，没什么新上架的。' },
          { user:'研二 · 小林', text:'以前经常逛，后来加了其他二手群，群里东西更多更新，就不怎么打开小程序了。' },
          { user:'大三 · 小赵', text:'上次买了个充电宝，用了两周就坏了，也找不到卖家。后来就不敢再买了。' }
        ]},
        new_users: { title:'新用户反馈（3条）', cards:[
          { user:'大一 · 小黄', text:'刚注册，想卖几本教材，但是发布流程好多步骤，填到一半放弃了。' },
          { user:'大一 · 小刘', text:'舍友推荐我来的，但打开首页不知道从哪开始，也没有新手引导。' },
          { user:'大二 · 小吴', text:'我想买二手教材，搜了半天都找不到我们专业用的那本。分类太乱了。' }
        ]}
      }
    },
    {
      id: 3, type: 'single_select',
      question: '基于目前的信息，你觉得最可能的核心问题是什么？',
      options: [
        { value: 'pricing', label: '商品定价偏高或偏低，缺乏定价参考' },
        { value: 'traffic', label: '平台流量不够，商品根本没被足够多人看到' },
        { value: 'trust', label: '商品描述和照片质量差，买卖双方缺乏信任' },
        { value: 'ux', label: '交易流程太复杂或体验不好' }
      ]
    },
    {
      id: 4, type: 'sort',
      question: '以下 5 个可能的改进方向，请按优先级从高到低排列。（点击调整顺序）',
      options: [
        { value: 'guide', label: '优化商品发布引导，帮卖家写更好的描述和拍照' },
        { value: 'fee', label: '降低或免收交易手续费，吸引更多用户' },
        { value: 'promo', label: '做一轮校园推广，增加平台流量' },
        { value: 'ux_simple', label: '简化交易和发布流程，减少步骤' },
        { value: 'credit', label: '引入卖家信用和商品评价系统' }
      ]
    },
    {
      id: 5, type: 'new_info',
      infoHTML: '<strong>📊 后台数据显示：</strong>80% 的商品在发布后 24 小时内至少被浏览过 5 次，但只有 3% 的商品收到了咨询留言。',
      question: '这个信息是否改变你之前的判断？',
      options: [
        { value: 'changed', label: '改变，我重新判断核心问题是', subInput: true, subPlaceholder: '请简要说明你新的判断' },
        { value: 'not_changed', label: '不改变，我坚持之前的判断因为', subInput: true, subPlaceholder: '请简要说明为什么' }
      ]
    },
    {
      id: 6, type: 'text',
      question: '请用 2-3 句话总结：你认为核心问题是什么，你会优先做什么，为什么。',
      minChars: 30, placeholder: '简述你的最终判断和优先行动……'
    }
  ]
};

// ========== PM 自选任务 ×3 ==========
const PM_SELECTABLE_TASKS = [
  {
    id: 'pm_feature_tradeoff',
    title: '功能取舍',
    tagline: '在开发资源有限时，判断什么功能必须做、什么可以不做',
    color: '#2563eb',
    steps: [
      {
        id: 1, type: 'cards_info', title: '背景',
        cards: [
          { title:'功能A：多人协作编辑', desc:'用户呼声最高，40% 的付费用户要求', effort:'开发量：4 周', risk:'技术复杂度高，可能延期' },
          { title:'功能B：模板市场', desc:'竞品已有，可能成为差异化优势', effort:'开发量：2 周', risk:'需要运营团队持续维护模板' },
          { title:'功能C：AI 智能摘要', desc:'新趋势，早期用户很感兴趣', effort:'开发量：3 周', risk:'依赖第三方 API，成本不确定' }
        ]
      },
      {
        id: 2, type: 'single_select',
        question: '开发资源只够做 1.5 个功能（大约 6 周工作量）。哪个必须做？',
        options: [
          { value:'A', label:'功能A：多人协作编辑（4周）—— 最多用户要' },
          { value:'B', label:'功能B：模板市场（2周）—— 最快上线' },
          { value:'C', label:'功能C：AI智能摘要（3周）—— 最新方向' }
        ]
      },
      {
        id: 3, type: 'resource_allocate', total: 6,
        question: '你有 6 周开发预算。请分配：',
        options: [
          { value:'A', label:'功能A：多人协作编辑', min:0, max:6, unit:'周' },
          { value:'B', label:'功能B：模板市场', min:0, max:6, unit:'周' },
          { value:'C', label:'功能C：AI智能摘要', min:0, max:6, unit:'周' }
        ]
      },
      {
        id: 4, type: 'single_select',
        question: '如果有用户强烈反对你的选择，你会？',
        options: [
          { value:'explain', label:'解释决策逻辑，说明资源限制和优先级考量' },
          { value:'compromise', label:'调整方案，给反对的用户一个折中版本' },
          { value:'data', label:'请用户提供更多数据，用数据重新评估' },
          { value:'stick', label:'坚持原方案，相信自己的判断' }
        ]
      },
      {
        id: 5, type: 'text',
        question: '请解释你的取舍逻辑：为什么这样分配资源？放弃的部分你如何考虑？',
        minChars: 30, placeholder: '说明你的取舍逻辑……'
      }
    ]
  },
  {
    id: 'pm_feedback_triage',
    title: '用户反馈分类',
    tagline: '面对多条矛盾的用户反馈，判断优先级和归类',
    color: '#7c3aed',
    steps: [
      {
        id: 1, type: 'cards_info', title: '你收到 6 条用户反馈',
        cards: [
          { title:'反馈1：搜索太慢', desc:'用户说搜索结果要等 5 秒以上，经常搜不到想要的东西' },
          { title:'反馈2：想要夜间模式', desc:'多位用户说晚上用太刺眼，希望增加暗色主题' },
          { title:'反馈3：数据导出', desc:'企业用户希望把数据导出到 Excel 做二次分析' },
          { title:'反馈4：新手引导缺失', desc:'新用户注册后不知道从哪开始，3 天内流失了 40%' },
          { title:'反馈5：想要更多模板', desc:'现有 10 个模板不够用，用户想要至少 50 个' },
          { title:'反馈6：App 经常闪退', desc:'部分安卓用户反馈打开特定页面时闪退' }
        ]
      },
      {
        id: 2, type: 'classify',
        question: '请把 6 条反馈归入三个类别（每类至少 1 条）',
        categories: [
          { id:'urgent', label:'🔴 紧急修复', desc:'影响核心体验或导致无法使用' },
          { id:'next', label:'🟡 下个版本', desc:'重要但可以排在下次迭代' },
          { id:'later', label:'⚪ 暂不处理', desc:'有价值但优先级低或需要更多验证' }
        ],
        items: ['反馈1：搜索太慢','反馈2：想要夜间模式','反馈3：数据导出','反馈4：新手引导缺失','反馈5：想要更多模板','反馈6：App经常闪退']
      },
      {
        id: 3, type: 'single_select',
        question: '反馈2（夜间模式）和反馈5（更多模板）看起来都是"加功能"。但资源只够做一个。你倾向？',
        options: [
          { value:'night', label:'先做夜间模式 —— 影响所有用户的基础体验' },
          { value:'templates', label:'先加模板 —— 模板可能直接带来转化提升' },
          { value:'neither', label:'两个都先不做 —— 优先解决新手流失（反馈4）' }
        ]
      },
      {
        id: 4, type: 'text',
        question: '请解释你的分类逻辑：为什么这样分组？最纠结的是哪一条？',
        minChars: 30, placeholder: '说明你的分类思路……'
      }
    ]
  },
  {
    id: 'pm_solution_design',
    title: '方案设计',
    tagline: '针对一个具体的用户行为问题，设计解决方案',
    color: '#059669',
    steps: [
      {
        id: 1, type: 'single_select',
        question: '一个阅读 App 想提高用户阅读完成率。数据显示用户在读到 30% 左右时退出率最高。你会先从哪里入手？',
        options: [
          { value:'content', label:'内容推荐 —— 推荐更适合用户当前状态的内容' },
          { value:'experience', label:'阅读体验 —— 优化字体、背景、翻页等阅读体验' },
          { value:'motivation', label:'激励体系 —— 设计阅读打卡、积分或成就系统' },
          { value:'social', label:'社交功能 —— 让用户能看到朋友的阅读动态' }
        ]
      },
      {
        id: 2, type: 'multi_select', maxSelect: 3,
        question: '你选择了从激励体系入手。MVP 第一版应该包含哪些功能？（选 3 个）',
        options: [
          { value:'checkin', label:'每日阅读打卡' },
          { value:'badge', label:'阅读成就徽章' },
          { value:'leaderboard', label:'好友阅读排行榜' },
          { value:'reward', label:'阅读换积分/优惠券' },
          { value:'reminder', label:'智能阅读提醒' },
          { value:'summary', label:'每周阅读报告' }
        ]
      },
      {
        id: 3, type: 'new_info',
        infoHTML: '<strong>📊 新增数据：</strong>进一步分析发现，退出集中在"长文章"（超过 5000 字）的第 30% 位置。短文章（2000 字以内）完成率正常。',
        question: '这个发现是否改变你的方向？',
        options: [
          { value:'switch', label:'改变 —— 问题可能不在激励，而在内容长度，我转向优化内容推荐', subInput:true, subPlaceholder:'简述你的新方向' },
          { value:'keep', label:'不改变 —— 激励体系仍然有效，但我会为长文章设计分段激励', subInput:true, subPlaceholder:'简述为什么' }
        ]
      },
      {
        id: 4, type: 'text',
        question: '简述你的最终方案、为什么选它、上线后你怎么判断它是否有效。',
        minChars: 30, placeholder: '描述方案、理由和验证方式……'
      }
    ]
  }
];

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
  bindEvents();
});

function bindEvents() {
  // 首页
  $('#btn-start').addEventListener('click', () => {
    showScreen('screen-info');
  });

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
        // 全部分流题完成 → 进入交互式统一基础任务
        calculateScores();
        showScreen('screen-task-unified');
        renderUnifiedTask();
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

// ================================================================
//  交互式任务引擎（统一任务 + 自选任务 + 行为记录）
// ================================================================

// 行为日志
const taskBehaviorLog = {
  unified: { started_at: null, completed_at: null, steps: [] },
  selected: { task_id: null, started_at: null, completed_at: null, steps: [] },
  selection_meta: { shown_tasks: [], chosen: null, not_chosen: [], selection_duration_ms: 0, select_started_at: null }
};

function logBehavior(taskType, stepData) {
  const entry = { ...stepData, timestamp: Date.now() };
  if (taskType === 'unified') {
    taskBehaviorLog.unified.steps.push(entry);
  } else {
    taskBehaviorLog.selected.steps.push(entry);
  }
}

// ========== 统一基础任务 ==========
let unifiedCurrentStep = 0;
let unifiedAnswers = {};

function renderUnifiedTask() {
  unifiedCurrentStep = 0;
  unifiedAnswers = {};
  taskBehaviorLog.unified.started_at = new Date().toISOString();
  taskBehaviorLog.unified.steps = [];
  renderUnifiedStep(0);
}

function renderUnifiedStep(index) {
  unifiedCurrentStep = index;
  const steps = UNIFIED_TASK.steps;
  if (index >= steps.length) {
    finishUnifiedTask();
    return;
  }
  const step = steps[index];
  const progressPct = Math.round((index / steps.length) * 100);

  let html = `<div class="fade-in">
    <div style="margin-bottom:12px;display:flex;align-items:center;gap:10px;">
      ${index > 0 ? `<button onclick="renderUnifiedStep(${index-1})" style="padding:4px 10px;border:1px solid #e5e7eb;border-radius:6px;background:#fff;color:#64748b;cursor:pointer;font-size:12px;font-family:inherit;white-space:nowrap;">← 上一步</button>` : `<span style="width:56px;"></span>`}
      <span style="font-size:13px;color:#94a3b8;">步骤 ${index+1}/${steps.length}</span>
      <div style="flex:1;height:3px;background:#e5e7eb;border-radius:2px;"><div style="height:100%;width:${progressPct}%;background:#2563eb;border-radius:2px;transition:width .3s;"></div></div>
    </div>
    <div class="screening-scenario" style="margin-bottom:16px;">${UNIFIED_TASK.scenario}</div>
    <div class="screening-prompt">${step.question}</div>`;

  // 展示上一步用户反馈（如有）
  if (step.id === 3 && unifiedAnswers[2]) {
    const fb = UNIFIED_TASK.steps[1].feedbackMap[unifiedAnswers[2]];
    if (fb) {
      html += `<div style="margin-bottom:16px;padding:16px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;">
        <p style="font-size:14px;font-weight:600;margin-bottom:10px;">${fb.title}</p>
        ${fb.cards.map(c => `<div style="margin-bottom:8px;padding:10px 12px;background:#f8fafc;border-radius:8px;font-size:13px;line-height:1.6;"><strong>${c.user}</strong>：${c.text}</div>`).join('')}
      </div>`;
    }
  }

  // 根据步骤类型渲染
  if (step.type === 'multi_select') {
    html += `<div class="screening-options" id="multi-select-group">
      ${step.options.map((opt,i) => `<button class="screening-opt" data-value="${opt.value}" style="text-align:left;" onclick="toggleMultiSelect(this,'${step.id}')">${opt.label}</button>`).join('')}
    </div>
    <button class="btn-primary" style="margin-top:16px;" id="btn-step-confirm" disabled onclick="confirmMultiSelect(${step.id},${step.maxSelect})">确认选择</button>`;
  } else if (step.type === 'single_select') {
    html += `<div class="screening-options">
      ${step.options.map(opt => `<button class="screening-opt" data-value="${opt.value}" style="text-align:left;" onclick="selectSingleAndNext(${step.id},'${opt.value}',${step.id===2?true:false})">${opt.label}</button>`).join('')}
    </div>`;
  } else if (step.type === 'sort') {
    const saved = unifiedAnswers[step.id] || step.options.map(o => o.value);
    html += `<div id="sort-list" style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px;">
      ${saved.map((v,i) => {
        const opt = step.options.find(o => o.value === v);
        return `<div class="sort-item" data-value="${v}" style="display:flex;align-items:center;gap:10px;padding:12px 14px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;font-size:14px;">
          <span style="color:#94a3b8;font-weight:600;min-width:20px;">${i+1}.</span>
          <span style="flex:1;">${opt ? opt.label : v}</span>
          <button onclick="moveSortItem('${v}',-1)" ${i===0?'disabled':''} style="padding:4px 8px;border:1px solid #e5e7eb;border-radius:6px;background:#fff;cursor:pointer;font-size:16px;">↑</button>
          <button onclick="moveSortItem('${v}',1)" ${i===saved.length-1?'disabled':''} style="padding:4px 8px;border:1px solid #e5e7eb;border-radius:6px;background:#fff;cursor:pointer;font-size:16px;">↓</button>
        </div>`;
      }).join('')}
    </div>
    <button class="btn-primary" onclick="confirmSort(${step.id})">确认排序，下一步</button>`;
  } else if (step.type === 'new_info') {
    html += `<div style="padding:16px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;margin-bottom:20px;font-size:14px;line-height:1.7;">${step.infoHTML}</div>
    <div class="screening-options">
      ${step.options.map(opt => `<button class="screening-opt" data-value="${opt.value}" style="text-align:left;" onclick="handleNewInfo('${step.id}','${opt.value}')">${opt.label}</button>`).join('')}
    </div>
    <div id="new-info-sub" style="margin-top:12px;display:none;">
      <textarea id="new-info-text" placeholder="" style="width:100%;height:80px;padding:10px;border:1px solid #e5e7eb;border-radius:8px;font-size:14px;font-family:inherit;"></textarea>
      <button class="btn-primary" style="margin-top:8px;" onclick="confirmNewInfo(${step.id})">确认，下一步</button>
    </div>`;
  } else if (step.type === 'text') {
    html += `<textarea id="step-text-${step.id}" placeholder="${step.placeholder || '请输入你的想法……'}" oninput="var l=this.value.length;var c=document.getElementById('step-char-count-${step.id}');if(c)c.textContent=l;var b=document.getElementById('btn-step-text-${step.id}');if(b)b.disabled=l<${step.minChars};" style="width:100%;height:120px;padding:14px;border:1px solid #e5e7eb;border-radius:10px;font-size:14px;font-family:inherit;line-height:1.7;resize:vertical;"></textarea>
    <div style="margin-top:6px;font-size:12px;color:#94a3b8;text-align:right;"><span id="step-char-count-${step.id}">0</span> / ${step.minChars} 字</div>
    <button class="btn-primary" style="margin-top:12px;" id="btn-step-text-${step.id}" disabled onclick="confirmTextStep(${step.id},${step.minChars})">确认，完成</button>`;
  }

  html += `</div>`;
  document.getElementById('unified-task-content').innerHTML = html;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 统一任务交互函数
function toggleMultiSelect(btn, stepId) {
  btn.classList.toggle('selected');
  const selected = document.querySelectorAll('#multi-select-group .screening-opt.selected');
  document.getElementById('btn-step-confirm').disabled = selected.length === 0;
}

function confirmMultiSelect(stepId, maxSelect) {
  const selected = [...document.querySelectorAll('#multi-select-group .screening-opt.selected')].map(b => b.dataset.value);
  if (selected.length > maxSelect) { alert(`最多选 ${maxSelect} 个`); return; }
  unifiedAnswers[stepId] = selected;
  logBehavior('unified', { step_id: stepId, type:'multi_select', selected, selection_order: selected });
  renderUnifiedStep(unifiedCurrentStep + 1);
}

function selectSingleAndNext(stepId, value, hasFeedback) {
  unifiedAnswers[stepId] = value;
  logBehavior('unified', { step_id: stepId, type:'single_select', selected: value });
  if (hasFeedback) {
    renderUnifiedStep(unifiedCurrentStep + 1); // 下一步展示反馈
  } else {
    renderUnifiedStep(unifiedCurrentStep + 1);
  }
}

function moveSortItem(value, direction) {
  const list = document.getElementById('sort-list');
  const items = [...list.querySelectorAll('.sort-item')];
  const idx = items.findIndex(el => el.dataset.value === value);
  if (idx < 0) return;
  const newIdx = idx + direction;
  if (newIdx < 0 || newIdx >= items.length) return;
  if (direction === -1) list.insertBefore(items[idx], items[newIdx]);
  else list.insertBefore(items[newIdx], items[idx]);
  // Update display numbers
  [...list.querySelectorAll('.sort-item')].forEach((el, i) => {
    el.querySelector('span').textContent = (i+1)+'.';
    const btns = el.querySelectorAll('button');
    btns[0].disabled = i === 0;
    btns[1].disabled = i === items.length - 1;
  });
}

function confirmSort(stepId) {
  const order = [...document.querySelectorAll('#sort-list .sort-item')].map(el => el.dataset.value);
  unifiedAnswers[stepId] = order;
  logBehavior('unified', { step_id: stepId, type:'sort', order });
  renderUnifiedStep(unifiedCurrentStep + 1);
}

function handleNewInfo(stepId, value) {
  const sub = document.getElementById('new-info-sub');
  sub.style.display = 'block';
  const textarea = document.getElementById('new-info-text');
  textarea.dataset.choice = value;
  const step = UNIFIED_TASK.steps.find(s => s.id === stepId);
  const opt = step.options.find(o => o.value === value);
  textarea.placeholder = opt ? opt.subPlaceholder : '';
  document.querySelectorAll('#screen-task-unified .screening-opt').forEach(b => b.classList.remove('selected'));
  document.querySelector(`#screen-task-unified .screening-opt[data-value="${value}"]`).classList.add('selected');
}

function confirmNewInfo(stepId) {
  const textarea = document.getElementById('new-info-text');
  const choice = textarea.dataset.choice;
  const reason = textarea.value.trim();
  if (!reason) { alert('请填写理由'); return; }
  unifiedAnswers[stepId] = { choice, reason };
  logBehavior('unified', { step_id: stepId, type:'new_info', choice, reason });
  renderUnifiedStep(unifiedCurrentStep + 1);
}

function confirmTextStep(stepId, minChars) {
  const text = document.getElementById('step-text-'+stepId).value.trim();
  if (text.length < minChars) return;
  unifiedAnswers[stepId] = text;
  logBehavior('unified', { step_id: stepId, type:'text', length: text.length });
  renderUnifiedStep(unifiedCurrentStep + 1);
}

function finishUnifiedTask() {
  taskBehaviorLog.unified.completed_at = new Date().toISOString();
  taskBehaviorLog.unified.answers = { ...unifiedAnswers };
  showScreen('screen-task-select');
  renderSelectableTasks();
}

// ========== 自选任务选择页 ==========
function renderSelectableTasks() {
  taskBehaviorLog.selection_meta.select_started_at = Date.now();
  taskBehaviorLog.selection_meta.shown_tasks = PM_SELECTABLE_TASKS.map(t => t.id);

  const html = `
    <div class="fade-in">
      <p style="font-size:14px;color:#64748b;margin-bottom:20px;">选择一个你最感兴趣的方向来完成。选择会作为兴趣参考，不影响能力评估。</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;" id="selectable-tasks-grid">
        ${PM_SELECTABLE_TASKS.map((t,i) => `
          <div class="rp-project-card selectable-task-card" data-task-id="${t.id}" style="cursor:pointer;border-left:4px solid ${t.color};">
            <h4 style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
              <span style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:8px;background:${t.color}15;color:${t.color};font-size:13px;font-weight:700;">${i+1}</span>
              ${t.title}
            </h4>
            <p style="font-size:13px;color:#64748b;line-height:1.6;">${t.tagline}</p>
            <p style="font-size:12px;color:#94a3b8;margin-top:8px;">约 3–5 分钟 · ${t.steps.length} 个步骤</p>
          </div>
        `).join('')}
      </div>
    </div>`;
  document.getElementById('selectable-tasks-content').innerHTML = html;
  // 事件委托绑定
  document.getElementById('selectable-tasks-grid').addEventListener('click', function(e) {
    const card = e.target.closest('.selectable-task-card');
    if (card) {
      const taskId = card.dataset.taskId;
      if (taskId) selectTask(taskId);
    }
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function selectTask(taskId) {
  const now = Date.now();
  taskBehaviorLog.selection_meta.chosen = taskId;
  taskBehaviorLog.selection_meta.not_chosen = PM_SELECTABLE_TASKS.filter(t => t.id !== taskId).map(t => t.id);
  taskBehaviorLog.selection_meta.selection_duration_ms = now - taskBehaviorLog.selection_meta.select_started_at;
  taskBehaviorLog.selected.task_id = taskId;
  taskBehaviorLog.selected.started_at = new Date().toISOString();
  taskBehaviorLog.selected.steps = [];

  const task = PM_SELECTABLE_TASKS.find(t => t.id === taskId);
  if (task) {
    window.selectedTask = task;
    window.selectedTaskStep = 0;
    window.selectedTaskAnswers = {};
    renderSelectedTaskStep(0);
    showScreen('screen-task');
  }
}

// ========== 自选任务执行 ==========
function renderSelectedTaskStep(index) {
  const task = window.selectedTask;
  if (!task) return;
  if (index >= task.steps.length) {
    finishSelectedTask();
    return;
  }
  window.selectedTaskStep = index;
  const step = task.steps[index];
  const progressPct = Math.round((index / task.steps.length) * 100);

  // 隐藏 task 页面中不需要的元素（空安全）
  const warmup = document.querySelector('#screen-task .task-warmup');
  const header = document.querySelector('#screen-task .screen-header');
  const titleEl = document.querySelector('#screen-task h2');
  const descEl = document.querySelector('#screen-task .screen-desc');
  const inputArea = document.querySelector('#screen-task .task-input-area');
  const submitBtn = document.querySelector('#screen-task #btn-task-submit');
  if (warmup) warmup.style.display = 'none';
  if (header) header.style.display = 'block';
  if (titleEl) titleEl.textContent = task.title;
  if (descEl) descEl.textContent = task.tagline;
  if (inputArea) inputArea.style.display = 'none';
  if (submitBtn) submitBtn.style.display = 'none';

  let html = `<div class="fade-in" style="margin-bottom:24px;">
    <div style="margin-bottom:20px;display:flex;align-items:center;gap:10px;">
      ${index > 0 ? `<button onclick="renderSelectedTaskStep(${index-1})" style="padding:4px 10px;border:1px solid #e5e7eb;border-radius:6px;background:#fff;color:#64748b;cursor:pointer;font-size:12px;font-family:inherit;white-space:nowrap;">← 上一步</button>` : `<span style="width:56px;"></span>`}
      <span style="font-size:13px;color:#94a3b8;">步骤 ${index+1}/${task.steps.length}</span>
      <div style="flex:1;height:3px;background:#e5e7eb;border-radius:2px;"><div style="height:100%;width:${progressPct}%;background:#2563eb;border-radius:2px;transition:width .3s;"></div></div>
    </div>`;

  if (step.type === 'cards_info') {
    html += `<h4 style="margin-bottom:12px;">${step.title}</h4>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:20px;">
      ${step.cards.map(c => `<div style="padding:16px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;">
        <p style="font-weight:600;font-size:14px;margin-bottom:6px;">${c.title}</p>
        <p style="font-size:13px;color:#64748b;line-height:1.6;margin-bottom:4px;">${c.desc}</p>
        <p style="font-size:12px;color:#94a3b8;">${c.effort || ''}${c.risk ? ' · '+c.risk : ''}</p>
      </div>`).join('')}
    </div>
    <button class="btn-primary" onclick="renderSelectedTaskStep(${index+1})">继续</button>`;
  } else if (step.type === 'single_select') {
    html += `<div class="screening-prompt">${step.question}</div>
    <div class="screening-options">
      ${step.options.map(opt => `<button class="screening-opt" data-value="${opt.value}" style="text-align:left;" onclick="selectedSingleNext(${index},'${opt.value}')">${opt.label}</button>`).join('')}
    </div>`;
  } else if (step.type === 'resource_allocate') {
    html += `<div class="screening-prompt">${step.question}</div>
    <p style="font-size:13px;color:#94a3b8;margin-bottom:12px;">总预算：${step.total} 周，请填写每个功能的分配（总和必须等于 ${step.total}）</p>
    ${step.options.map(opt => `<div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;padding:10px 14px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;">
      <span style="flex:1;font-size:14px;">${opt.label}</span>
      <input type="number" class="resource-input" data-value="${opt.value}" min="${opt.min}" max="${opt.max}" value="${opt.min}" style="width:70px;padding:8px;border:1px solid #e5e7eb;border-radius:6px;text-align:center;font-size:14px;" onchange="updateResourceSum(${step.total})">
      <span style="font-size:13px;color:#94a3b8;">${opt.unit}</span>
    </div>`).join('')}
    <div style="text-align:right;font-size:14px;margin-bottom:16px;">剩余：<strong id="resource-remain">${step.total}</strong> 周</div>
    <button class="btn-primary" id="btn-resource-confirm" onclick="confirmResourceAlloc(${index},${step.total})">确认分配</button>`;
  } else if (step.type === 'classify') {
    html += `<div class="screening-prompt">${step.question}</div>`;
    step.categories.forEach(cat => {
      html += `<div style="margin-bottom:14px;padding:12px 14px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;">
        <p style="font-weight:600;font-size:14px;margin-bottom:6px;">${cat.label} <span style="font-weight:400;font-size:12px;color:#94a3b8;">${cat.desc}</span></p>
        <div class="classify-zone" data-cat="${cat.id}" style="min-height:36px;display:flex;flex-wrap:wrap;gap:6px;"></div>
      </div>`;
    });
    html += `<div style="margin-bottom:16px;padding:12px 14px;background:#f8fafc;border:1px dashed #e5e7eb;border-radius:10px;">
      <p style="font-weight:600;font-size:14px;margin-bottom:8px;">📥 待分类（点击目标分类按钮直接归类）</p>
      <div class="classify-zone" id="classify-pool" style="min-height:36px;display:flex;flex-wrap:wrap;gap:6px;">
        ${step.items.map((item,i) => `
          <div class="classify-pool-item" data-idx="${i}" style="display:inline-flex;align-items:center;gap:4px;padding:6px 10px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;font-size:13px;">
            <span style="margin-right:4px;">${item}</span>
            <button onclick="classifyTo('urgent',${i})" title="紧急修复" style="padding:2px 6px;border:1px solid #fecaca;border-radius:4px;background:#fef2f2;color:#dc2626;cursor:pointer;font-size:11px;white-space:nowrap;">🔴 紧急</button>
            <button onclick="classifyTo('next',${i})" title="下个版本" style="padding:2px 6px;border:1px solid #fde68a;border-radius:4px;background:#fffbeb;color:#d97706;cursor:pointer;font-size:11px;white-space:nowrap;">🟡 下版</button>
            <button onclick="classifyTo('later',${i})" title="暂不处理" style="padding:2px 6px;border:1px solid #e5e7eb;border-radius:4px;background:#f8fafc;color:#64748b;cursor:pointer;font-size:11px;white-space:nowrap;">⚪ 暂不</button>
          </div>
        `).join('')}
      </div>
    </div>
    <button class="btn-primary" id="btn-classify-confirm" disabled onclick="confirmClassify(${index})" style="margin-top:16px;">确认分类</button>`;
  } else if (step.type === 'new_info') {
    html += `<div style="padding:16px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;margin-bottom:20px;font-size:14px;line-height:1.7;">${step.infoHTML}</div>
    <div class="screening-prompt">${step.question}</div>
    <div class="screening-options">
      ${step.options.map(opt => `<button class="screening-opt" data-value="${opt.value}" style="text-align:left;" onclick="selectedNewInfo(${index},'${opt.value}')">${opt.label}</button>`).join('')}
    </div>
    <div id="selected-new-info-sub" style="margin-top:12px;display:none;">
      <textarea id="selected-new-info-text" placeholder="" style="width:100%;height:80px;padding:10px;border:1px solid #e5e7eb;border-radius:8px;font-size:14px;font-family:inherit;"></textarea>
      <button class="btn-primary" style="margin-top:8px;" onclick="confirmSelectedNewInfo(${index})">确认，下一步</button>
    </div>`;
  } else if (step.type === 'text') {
    html += `<div class="screening-prompt">${step.question}</div>
    <textarea id="selected-step-text" placeholder="${step.placeholder || ''}" oninput="var l=this.value.length;var c=document.getElementById('selected-char-count');if(c)c.textContent=l;var b=document.getElementById('btn-selected-text');if(b)b.disabled=l<${step.minChars};" style="width:100%;height:120px;padding:14px;border:1px solid #e5e7eb;border-radius:10px;font-size:14px;font-family:inherit;line-height:1.7;resize:vertical;"></textarea>
    <div style="margin-top:6px;font-size:12px;color:#94a3b8;text-align:right;"><span id="selected-char-count">0</span> / ${step.minChars} 字</div>
    <button class="btn-primary" style="margin-top:12px;" id="btn-selected-text" disabled onclick="confirmSelectedText(${index},${step.minChars})">确认，完成</button>`;
  }

  html += `</div>`;

  // 渲染在 task 页面的 scenario 区域
  const scenarioEl = document.getElementById('task-scenario');
  if (scenarioEl) {
    scenarioEl.innerHTML = html;
    scenarioEl.style.display = 'block';
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function selectedSingleNext(stepIdx, value) {
  window.selectedTaskAnswers[stepIdx] = value;
  logBehavior('selected', { step_id: stepIdx, type:'single_select', selected: value });
  renderSelectedTaskStep(stepIdx + 1);
}

function updateResourceSum(total) {
  const inputs = document.querySelectorAll('.resource-input');
  let sum = 0;
  inputs.forEach(inp => sum += parseInt(inp.value) || 0);
  const remain = total - sum;
  document.getElementById('resource-remain').textContent = remain;
  document.getElementById('btn-resource-confirm').disabled = remain !== 0;
}

function confirmResourceAlloc(stepIdx, total) {
  const inputs = document.querySelectorAll('.resource-input');
  const alloc = {};
  inputs.forEach(inp => alloc[inp.dataset.value] = parseInt(inp.value) || 0);
  window.selectedTaskAnswers[stepIdx] = alloc;
  logBehavior('selected', { step_id: stepIdx, type:'resource_allocate', allocation: alloc });
  renderSelectedTaskStep(stepIdx + 1);
}

let classifyState = {};

// 直接归类到指定分类
function classifyTo(catId, idx) {
  const zone = document.querySelector(`.classify-zone[data-cat="${catId}"]`);
  const poolItem = document.querySelector(`#classify-pool .classify-pool-item[data-idx="${idx}"]`);
  if (!zone || !poolItem) return;

  // 将待分类项转为已分类标签
  const text = poolItem.querySelector('span').textContent;
  const tag = document.createElement('span');
  tag.className = 'classified-tag';
  tag.dataset.idx = idx;
  tag.dataset.cat = catId;
  tag.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:4px 8px;background:#f1f5f9;border:1px solid #e5e7eb;border-radius:6px;font-size:12px;cursor:pointer;';
  tag.innerHTML = `${text} <button onclick="unclassify(this)" style="padding:0 4px;border:none;background:none;color:#94a3b8;cursor:pointer;font-size:13px;line-height:1;" title="退回待分类">↩</button>`;
  zone.appendChild(tag);

  // 从待分类池移除
  poolItem.remove();
  updateClassifyConfirm();
}

// 从分类区退回待分类池
function unclassify(btn) {
  const tag = btn.closest('.classified-tag');
  if (!tag) return;
  const idx = tag.dataset.idx;
  const text = tag.textContent.replace('↩', '').trim();

  // 重建待分类项
  const pool = document.getElementById('classify-pool');
  const div = document.createElement('div');
  div.className = 'classify-pool-item';
  div.dataset.idx = idx;
  div.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:6px 10px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;font-size:13px;';
  div.innerHTML = `<span style="margin-right:4px;">${text}</span>
    <button onclick="classifyTo('urgent',${idx})" title="紧急修复" style="padding:2px 6px;border:1px solid #fecaca;border-radius:4px;background:#fef2f2;color:#dc2626;cursor:pointer;font-size:11px;">🔴 紧急</button>
    <button onclick="classifyTo('next',${idx})" title="下个版本" style="padding:2px 6px;border:1px solid #fde68a;border-radius:4px;background:#fffbeb;color:#d97706;cursor:pointer;font-size:11px;">🟡 下版</button>
    <button onclick="classifyTo('later',${idx})" title="暂不处理" style="padding:2px 6px;border:1px solid #e5e7eb;border-radius:4px;background:#f8fafc;color:#64748b;cursor:pointer;font-size:11px;">⚪ 暂不</button>`;
  pool.appendChild(div);

  tag.remove();
  updateClassifyConfirm();
}

// 检查待分类池是否为空
function updateClassifyConfirm() {
  const poolItems = document.querySelectorAll('#classify-pool .classify-pool-item');
  const btn = document.getElementById('btn-classify-confirm');
  if (btn) btn.disabled = poolItems.length > 0;
}

function confirmClassify(stepIdx) {
  const result = {};
  document.querySelectorAll('.classify-zone').forEach(zone => {
    const cat = zone.dataset.cat || zone.id;
    if (cat === 'classify-pool') return;
    result[cat] = [...zone.querySelectorAll('.classified-tag')].map(tag => tag.textContent.replace('↩','').trim());
  });
  window.selectedTaskAnswers[stepIdx] = result;
  logBehavior('selected', { step_id: stepIdx, type:'classify', classification: result });
  renderSelectedTaskStep(stepIdx + 1);
}

function selectedNewInfo(stepIdx, value) {
  const sub = document.getElementById('selected-new-info-sub');
  sub.style.display = 'block';
  document.getElementById('selected-new-info-text').dataset.choice = value;
  const step = window.selectedTask.steps[stepIdx];
  const opt = step.options.find(o => o.value === value);
  document.getElementById('selected-new-info-text').placeholder = opt ? opt.subPlaceholder : '';
  document.querySelectorAll('#task-scenario .screening-opt').forEach(b => b.classList.remove('selected'));
  document.querySelector(`#task-scenario .screening-opt[data-value="${value}"]`).classList.add('selected');
}

function confirmSelectedNewInfo(stepIdx) {
  const textarea = document.getElementById('selected-new-info-text');
  const choice = textarea.dataset.choice;
  const reason = textarea.value.trim();
  if (!reason) { alert('请填写理由'); return; }
  window.selectedTaskAnswers[stepIdx] = { choice, reason };
  logBehavior('selected', { step_id: stepIdx, type:'new_info', choice, reason });
  renderSelectedTaskStep(stepIdx + 1);
}

function confirmSelectedText(stepIdx, minChars) {
  const text = document.getElementById('selected-step-text').value.trim();
  if (text.length < minChars) return;
  window.selectedTaskAnswers[stepIdx] = text;
  logBehavior('selected', { step_id: stepIdx, type:'text', length: text.length });
  renderSelectedTaskStep(stepIdx + 1);
}

function finishSelectedTask() {
  taskBehaviorLog.selected.completed_at = new Date().toISOString();
  taskBehaviorLog.selected.answers = { ...window.selectedTaskAnswers };

  // 恢复 task 页面元素
  document.querySelector('#screen-task .task-warmup').style.display = '';
  document.querySelector('#screen-task .task-input-area').style.display = '';
  document.querySelector('#screen-task #btn-task-submit').style.display = '';
  document.getElementById('task-scenario').style.display = 'none';

  // 提取所有开放式文字回答
  const allTextAnswers = [];
  Object.values(unifiedAnswers).forEach(v => {
    if (typeof v === 'string') allTextAnswers.push(v);
    if (v && typeof v === 'object' && v.reason) allTextAnswers.push(v.reason);
  });
  Object.values(window.selectedTaskAnswers).forEach(v => {
    if (typeof v === 'string') allTextAnswers.push(v);
    if (v && typeof v === 'object' && v.reason) allTextAnswers.push(v.reason);
  });
  state.taskResponse = allTextAnswers.join('\n\n---\n\n');
  state.selectedTaskId = taskBehaviorLog.selected.task_id;
  state.unifiedAnswers = unifiedAnswers;
  state.selectedTaskAnswers = window.selectedTaskAnswers;

  // 自动提交
  showScreen('screen-loading');
  simulateLoadingSteps();
  submitAllTasks();
}

// ========== 更新后的提交流程 ==========
async function callStructuredAnalysisAPI() {
  const scores = state.screeningScores;
  const unifiedLog = taskBehaviorLog.unified;
  const selectedLog = taskBehaviorLog.selected;
  const selectionMeta = taskBehaviorLog.selection_meta;

  const systemPrompt = `你是一位职业倾向分析助手，基于结构化的岗位能力模型和用户行为数据进行分析。

重要原则：
1. 你必须引用用户的具体行为作为证据。没有证据不要强行判断。
2. 每个能力维度评分必须包含置信度和可能的其他解释。
3. 兴趣选择（用户选了哪个任务）仅作为辅助参考，不能作为能力匹配的主依据。
4. 分析帮助用户缩小方向，不是科学诊断。表述中体现这一点。
5. 必须输出严格的JSON格式。

输出JSON格式：
{
  "meta": {"model_version":"v1.0","task_version":"unified_basic_v1"},
  "competency_scores": [
    {"dimension":"维度名","score":4,"max_score":5,"confidence":0.8,"evidence":[{"step":"用户行为描述","interpretation":"这说明什么"}],"alternative_explanation":"可能的其他解释","needs_more_validation":false}
  ],
  "role_matches": [
    {"role":"产品经理","match_score":0.72,"aligned_dimensions":["维度1"],"gap_dimensions":["维度2"],"evidence_summary":"总结","risk_note":"风险说明"}
  ],
  "behavioral_observations": {
    "information_gathering_style":"偏好描述",
    "decision_revision_willingness":"是否愿意根据新信息调整",
    "interest_signal":"用户选择了什么任务",
    "interest_signal_confidence":"low",
    "interest_signal_note":"兴趣仅辅助参考"
  },
  "overall_confidence":0.65,
  "confidence_note":"基于2个任务的分析说明"
}

岗位能力模型参考：
${JSON.stringify(COMPETENCY_MODELS, null, 2)}`;

  // 构建用户行为摘要
  const unifiedSummary = unifiedLog.steps.map(s => {
    if (s.type === 'multi_select') return `步骤${s.step_id}[多选]: 选择了 ${s.selected.join('、')}`;
    if (s.type === 'single_select') return `步骤${s.step_id}[单选]: 选择了 ${s.selected}`;
    if (s.type === 'sort') return `步骤${s.step_id}[排序]: 排列顺序 ${s.order.join(' → ')}`;
    if (s.type === 'new_info') return `步骤${s.step_id}[新信息]: 面对新数据选择了"${s.choice}"，理由: ${s.reason}`;
    if (s.type === 'text') return `步骤${s.step_id}[文字说明]: ${s.length}字`;
    return '';
  }).filter(Boolean).join('\n');

  const selectedSummary = selectedLog.steps.map(s => {
    if (s.type === 'resource_allocate') return `[资源分配]: ${JSON.stringify(s.allocation)}`;
    if (s.type === 'classify') return `[分类]: ${JSON.stringify(s.classification)}`;
    if (s.type === 'new_info') return `[新信息]: 选择"${s.choice}"，理由: ${s.reason}`;
    if (s.type === 'single_select') return `[单选]: 选择了 ${s.selected}`;
    if (s.type === 'text') return `[文字说明]: ${s.length}字，内容: ${window.selectedTaskAnswers ? (window.selectedTaskAnswers[Object.keys(window.selectedTaskAnswers).find(k => typeof window.selectedTaskAnswers[k]==='string')] || '').substring(0,200) : ''}`;
    return '';
  }).filter(Boolean).join('\n');

  const allText = [];
  Object.values(unifiedAnswers).forEach(v => {
    if (typeof v === 'string') allText.push(v);
    if (v && typeof v === 'object' && v.reason) allText.push(v.reason);
  });
  Object.values(window.selectedTaskAnswers || {}).forEach(v => {
    if (typeof v === 'string') allText.push(v);
    if (v && typeof v === 'object' && v.reason) allText.push(v.reason);
  });

  const userPrompt = `## 用户基本信息
- 专业背景：${state.userData.background}
- 已有经历：${state.userData.experiences.join('、')}
- 技术基础：${state.userData.tech.join('、')}
- 每周可投入时间：${state.userData.hours}
- 预计求职时间：${state.userData.timeline}
- 感兴趣的方向：${state.userData.interests.join('、')}
- 排斥的方向：${state.userData.dislikes.join('、')}

## 分流题结果
- 产品经理倾向：${scores.pm}/5
- 项目经理倾向：${scores.project}/5
- 内容运营倾向：${scores.content}/5
- 电商运营倾向：${scores.ecommerce}/5

## 统一基础任务：${UNIFIED_TASK.title}
场景：${UNIFIED_TASK.scenario}

用户行为记录：
${unifiedSummary}

## 自选任务
用户从3个任务中选择了：${selectionMeta.chosen}
未选择：${selectionMeta.not_chosen.join('、')}
选择耗时：${selectionMeta.selection_duration_ms}ms

自选任务行为记录：
${selectedSummary}

## 用户所有文字回答
${allText.join('\n\n---\n\n')}

请基于以上数据，按照岗位能力模型进行结构化分析。输出必须为严格的JSON。`;

  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
  let jsonStr = content.trim();
  if (jsonStr.startsWith('```json')) jsonStr = jsonStr.replace(/```json\s*/, '').replace(/```\s*$/, '');
  else if (jsonStr.startsWith('```')) jsonStr = jsonStr.replace(/```\s*/, '').replace(/```\s*$/, '');
  try { return JSON.parse(jsonStr); }
  catch (e) {
    const match = jsonStr.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error('AI 返回格式异常，请重试');
  }
}

async function submitAllTasks() {
  try {
    const result = await callStructuredAnalysisAPI();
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

// ========== 更新流程路由 ==========
// 覆盖原来的 renderTask 和 submitTask
const _origRenderTask = renderTask;
renderTask = function() { /* no-op: 由统一任务引擎接管 */ };
const _origSubmitTask = submitTask;
submitTask = function() { /* no-op: 由 finishSelectedTask 接管 */ };

// ========== 提交任务（旧接口保留兼容） ==========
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

  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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

// ========== 结构化结果 → 旧格式适配 ==========
function normalizeResult(raw) {
  // 新结构化格式 → 转换为统一渲染格式
  if (raw.competency_scores && raw.role_matches) {
    const primary = raw.role_matches[0] || {};
    const alternatives = raw.role_matches.slice(1, 3) || [];

    // 能力维度 → 思考证据
    const thinkingEvidence = raw.competency_scores
      .filter(c => c.evidence && c.evidence.length > 0)
      .slice(0, 5)
      .map(c => ({
        quote: c.evidence[0]?.step || c.dimension,
        analysis: `【${c.dimension}】得分 ${c.score}/${c.max_score}（置信度 ${Math.round(c.confidence*100)}%）。${c.evidence[0]?.interpretation || ''}${c.alternative_explanation ? '。注意：' + c.alternative_explanation : ''}`
      }));

    // 能力缺口从 gap_dimensions 提取
    const gaps = primary.gap_dimensions || [];
    const gapDescriptions = gaps.map(g => {
      const dim = raw.competency_scores.find(c => c.dimension === g);
      return dim ? `${g}（得分 ${dim.score}/${dim.max_score}）——建议通过实战项目重点练习` : g;
    });

    return {
      thinking_evidence: thinkingEvidence,
      primary_recommendation: {
        role: primary.role || '产品经理',
        match_reasons: [primary.evidence_summary || '', ...(primary.aligned_dimensions || []).map(d => `在"${d}"维度表现突出`)].filter(Boolean).slice(0, 4),
        ability_gaps: gapDescriptions.length > 0 ? gapDescriptions : ['暂无明确缺口数据'],
        potential_mismatch: primary.risk_note || '',
        confidence: raw.overall_confidence > 0.7 ? '中高' : '中',
        confidence_note: raw.confidence_note || ''
      },
      alternative_recommendations: alternatives.map(a => ({
        role: a.role || '',
        match_reasons: [a.evidence_summary || ''],
        ability_gaps: a.gap_dimensions || [],
        potential_mismatch: a.risk_note || ''
      })),
      summary: (raw.behavioral_observations?.interest_signal_note || '') + '。' + (raw.confidence_note || ''),
      // 额外结构化数据
      _structured: {
        competency_scores: raw.competency_scores || [],
        behavioral_observations: raw.behavioral_observations || {},
        overall_confidence: raw.overall_confidence || 0
      }
    };
  }
  return raw; // 旧格式直接返回
}

// ========== 结果页渲染 ==========
function renderResults(result) {
  result = normalizeResult(result);
  const structured = result._structured;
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

      <!-- 能力维度评分 -->
      ${structured ? `
      <div class="thinking-section">
        <h3>📊 能力维度评分</h3>
        ${structured.competency_scores.map(c => `
          <div style="margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
              <span style="font-size:14px;font-weight:500;">${escapeHTML(c.dimension)}</span>
              <span style="font-size:13px;color:#64748b;">${c.score}/${c.max_score} <span style="font-size:11px;color:#94a3b8;">置信度 ${Math.round(c.confidence*100)}%</span></span>
            </div>
            <div style="height:6px;background:#e5e7eb;border-radius:3px;overflow:hidden;">
              <div style="height:100%;width:${(c.score/c.max_score*100).toFixed(0)}%;background:${c.score>=4?'#2563eb':c.score>=2?'#f59e0b':'#ef4444'};border-radius:3px;transition:width .5s;"></div>
            </div>
          </div>
        `).join('')}
        ${structured.behavioral_observations ? `
        <div style="margin-top:16px;padding:12px 14px;background:#f8fafc;border-radius:10px;font-size:13px;line-height:1.7;">
          <strong>行为观察：</strong>
          ${structured.behavioral_observations.information_gathering_style ? `信息收集偏好：${escapeHTML(structured.behavioral_observations.information_gathering_style)}<br>` : ''}
          ${structured.behavioral_observations.decision_revision_willingness ? `面对新数据时：${escapeHTML(structured.behavioral_observations.decision_revision_willingness)}<br>` : ''}
          ${structured.behavioral_observations.interest_signal ? `兴趣信号（仅辅助参考）：${escapeHTML(structured.behavioral_observations.interest_signal)}<br>` : ''}
        </div>` : ''}
      </div>` : ''}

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

      <!-- 微任务提示 -->
      <div style="background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:16px 20px;margin-bottom:32px;display:flex;align-items:center;gap:14px;box-shadow:0 1px 2px rgba(15,23,42,0.03);">
        <div style="width:36px;height:36px;border-radius:50%;background:#2563eb;color:#fff;display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0;">⚡</div>
        <div style="flex:1;">
          <p style="font-size:14px;font-weight:600;color:#111827;margin-bottom:2px;">不需要准备任何东西，现在就能开始</p>
          <p style="font-size:13px;color:#64748b;">第一个任务只需要 20 分钟，打开一个 App 就能做。如果条件不具备，每个任务下方都有替代方案。</p>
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
function taskCard(week, title, desc, details, time, output, standard, skills, alt) {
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
      ${alt ? `
      <div style="margin-top:16px;padding:12px 14px;background:#FFFBEB;border-radius:10px;font-size:13px;color:#92400e;line-height:1.6;">
        <strong>替代方案（如果你没有条件做以上任务）：</strong>${escapeHTML(alt)}
      </div>` : ''}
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
          '需求分析、产品判断、用户场景思维',
          '花 20 分钟做一个微任务：打开微信，观察"收藏"功能，写下三个问题——谁在用这个功能？他们收藏了什么？如果让你加一个功能你会加什么？不需要写长文，三个要点即可。')}
        ${tc(2, '用户观察',
          '找 3 个人实际使用你上周分析的功能，观察他们的行为并记录发现。',
          '操作步骤：① 找 3 个朋友（最好背景不同），让他们用你分析的那个功能；② 不说话，不引导，纯观察——他们哪里卡住了、哪里困惑了、做了哪些你没想到的操作；③ 记录至少 2 个你之前没意识到的用户行为，并分析原因。',
          '2–3 小时',
          '用户观察记录 + 1 个关键发现',
          '记录了至少 2 个你之前没意识到的用户行为，并能分析原因',
          '用户研究、观察分析、共情能力',
          '如果找不到 3 个人，去应用商店看同一个 App 的 10 条用户评价，分析用户提到的痛点类型，总结 3 个共性问题。')}
      `)}

      ${phases >= 3 ? phaseBlock(2, '实践产品方法', '第 3–4 周 · 用标准方法做一个完整练习', `
        ${tc(3, '撰写需求文档',
          '基于前两周的发现，写一份简易需求文档，描述改进目标和方案。',
          '操作步骤：① 基于前两周的功能分析和用户观察，确定你要改什么；② 写一份简易需求文档（2-3 页），包含用户场景描述、问题定义、解决思路、成功标准；③ 参考 PRD 格式但不需要完整 PRD，重点是逻辑清晰而非格式规范。',
          '4–5 小时',
          '简易需求文档（2-3 页）',
          '包含用户场景、问题定义、解决思路和成功标准',
          '文档撰写、方案设计、逻辑表达',
          '如果觉得 PRD 太正式，先写一份 500 字的"改进提议"：你想改什么、为什么、改了之后用户会有什么变化。')}
        ${tc(4, '绘制流程草图',
          '画一个简单的页面流程或草图，让别人能理解用户如何操作。',
          '操作步骤：① 用手绘、PPT、墨刀或 Figma 免费版画出你改进后的功能流程；② 让另一个人看你的草图，观察他能否理解用户的操作路径；③ 根据反馈迭代一版。',
          '3–4 小时',
          '功能流程图或页面草图',
          '能向别人解释清楚用户的操作流程和核心交互',
          '原型设计、交互思维、沟通表达',
          '如果不会用设计工具，用笔在纸上画草图拍照，或在 PPT 里用方框和箭头拼出流程即可。')}
      `) : ''}

      ${phaseBlock(phases >= 3 ? 3 : 2, '作品集与求职准备', `第${phases >= 3 ? '5–6' : '3–4'}周 · 把前面的工作转化为求职材料`, `
        ${tc(phases >= 3 ? 5 : 3, '整理作品集',
          '把前面所有产出整理成一份 PDF 作品集，每页讲述一个完整的分析故事。',
          '操作步骤：① 收集前几周的所有产出（分析文档、观察记录、需求文档、流程图）；② 每页安排：项目背景 → 你的分析过程 → 你的方案 → 你的反思；③ 控制在 3-5 页，简洁有力，导出为 PDF。',
          '4–5 小时',
          'PDF 作品集（3-5 页）',
          '每页包含完整的"背景→分析→方案→反思"闭环',
          '作品整理、项目表达、叙事能力',
          '如果觉得 PDF 太正式，先用 Notion/语雀写一页项目总结，包含背景、分析、方案、反思四个部分。')}
        ${tc(phases >= 3 ? 6 : 4, '修改简历并开始投递',
          '针对目标岗位修改简历，将作品集项目转化为简历中的项目经历。',
          '操作步骤：① 将作品集中的项目用 STAR 法则写成简历项目经历；② 明确列出 5-10 个目标公司和岗位；③ 针对每个岗位微调简历侧重点；④ 开始投递并记录反馈。',
          '5–6 小时',
          '更新后的简历 + 投递清单',
          '简历中的项目经历引用了作品集中的具体案例，列出明确的目标岗位',
          '简历优化、求职策略、自我营销',
          '如果还没有明确的投递目标，先在招聘网站上搜 10 个目标岗位，把 JD 中重复出现的能力要求提取出来。')}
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
          '复盘分析、流程梳理、问题诊断',
          '如果没有参与过正式项目，复盘一次小组作业或社团活动也可以——关键是有时间线和关键决策点。')}
        ${tc(2, '模拟项目计划',
          '假设要组织一场线下活动，写出完整的项目计划书。',
          '操作步骤：① 设定场景：4 周内组织一场 50 人的线下分享活动；② 写出项目目标、关键里程碑、人员分工、风险预案、沟通计划；③ 用表格或列表呈现，不需要专业模板。',
          '3–4 小时',
          '活动项目计划书',
          '包含目标、里程碑、分工、风险和沟通计划五个要素',
          '项目规划、风险预判、资源协调',
          '如果没有组织活动的场景，可以为一个假想的场景（如"帮社团办一场招新宣讲"）做计划书，重点是结构完整而非真实执行。')}
      `)}
      ${phaseBlock(2, '工具与求职', '第 3–4 周 · 工具化呈现 + 投递准备', `
        ${tc(3, '学习基础工具并整理作品',
          '用项目管理工具重新组织前两周的产出，形成可视化作品集。',
          '操作步骤：① 了解 Trello / Notion / 飞书多维表格的基本用法（选一个即可）；② 把你第 1-2 周的复盘和计划用工具重新组织成看板或甘特图；③ 截图或导出，整理成作品集。',
          '4–5 小时',
          '工具化项目计划 + 作品集',
          '用至少一个工具呈现了项目计划，能向别人展示和讲解',
          '工具应用、可视化呈现、文档整理',
          '如果不想注册新工具，用 Excel 或飞书多维表格做一个简易甘特图，效果一样。')}
        ${tc(4, '修改简历并投递',
          '针对项目经理相关岗位修改简历，提炼项目经历。',
          '操作步骤：① 将项目复盘和计划书用 STAR 法则写入简历；② 在项目描述中强调"在 X 时间内协调 Y 人完成 Z 目标"；③ 列出目标公司和岗位，开始投递。',
          '4–5 小时',
          '更新后的简历 + 投递清单',
          '简历中的项目经历有明确的时间、规模和成果描述',
          '简历优化、成果量化、求职策略',
          '如果还没有投递目标，先搜 10 个项目经理岗位的 JD，提取高频关键词。')}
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
          '内容分析、数据提取、策略归纳',
          '如果找不到 3 个同类型账号，分析 1 个账号的 15 条内容也可，重点是系统性地拆解而非数量。')}
        ${tc(2, '动手做内容',
          '基于分析结果，选择一个平台，自己创作并发布内容。',
          '操作步骤：① 选择小红书 / 公众号 / 知乎中的一个平台；② 基于上周的分析，自己创作并发布 2-3 条内容；③ 记录每条内容的选题思路、制作过程和发布后的数据。即使数据不好看，复盘本身就是有价值的产出。',
          '4–6 小时',
          '2-3 条已发布内容 + 内容复盘记录',
          '每条内容都有选题说明和数据追踪，并做了初步复盘',
          '内容创作、选题策划、数据追踪',
          '如果不想公开发布，在手机备忘录或 Notion 里写也可以——重点是完成"选题→制作→复盘"的完整闭环。')}
      `)}
      ${phaseBlock(2, '策略与求职', '第 3–4 周 · 策略方案 + 作品集', `
        ${tc(3, '制定内容策略',
          '为一个知识类账号写一份月度内容策略方案。',
          '操作步骤：① 假设你负责一个知识类账号的内容；② 写出目标受众、内容定位、选题规划（至少 8 个选题）、发布节奏、互动策略、效果衡量指标；③ 参考你第 1 周的分析框架来支撑你的策略。',
          '4–5 小时',
          '内容策略方案（3-5 页）',
          '包含受众定位、选题规划、发布节奏和效果指标',
          '策略规划、受众分析、系统性思维',
          '如果对某些模块不确定（如发布节奏），先标记为"待验证"，写一个你觉得合理的假设即可，后续可以调整。')}
        ${tc(4, '作品集 + 简历',
          '整理所有产出为作品集，修改简历并开始投递。',
          '操作步骤：① 整理分析报告 + 自己做的内容 + 策略方案为一个作品集 PDF；② 用数据化语言描述你的内容分析和创作经历；③ 修改简历，列出目标公司和岗位，开始投递。',
          '4–5 小时',
          'PDF 作品集 + 更新简历',
          '作品集展示了"分析→创作→数据反馈→迭代"的完整闭环',
          '作品整理、数据化表达、求职策略',
          '如果作品集材料不够，把第 1 周的内容分析报告作为主项目即可，一份好的分析比 3 份平庸的内容更有说服力。')}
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
          '竞品分析、数据对比、商业判断',
          '如果对品类不熟悉，从你最近买过的商品开始分析——你已经是一个真实消费者了，分析自己的决策过程就是第一步。')}
        ${tc(2, '数据拆解练习',
          '选一个店铺或商品，基于公开信息推算运营数据。',
          '操作步骤：① 选一个你感兴趣的店铺或商品；② 尝试拆解运营数据：流量从哪里来（搜索/推荐/付费）、用户进店后可能的行为路径、转化率大致水平；③ 不需要真实后台数据，根据销量、评价数、排名变化做合理估算，重点展示你的推算逻辑。',
          '3–4 小时',
          '运营数据分析练习（含假设与推算过程）',
          '数据推算有清晰的逻辑链，标注了假设和不确定性',
          '数据分析、逻辑推算、商业敏感度',
          '如果找不到合适的店铺数据，在淘宝搜索一个品类，观察搜索结果第一页的 10 个商品，用"销量排序"和"综合排序"对比差异，分析原因。')}
      `)}
      ${phaseBlock(2, '实践与求职', '第 3–4 周 · 优化方案 + 求职材料', `
        ${tc(3, '优化方案练习',
          '基于前两周分析，为一个商品提出具体优化建议。',
          '操作步骤：① 基于前两周的竞品分析和数据拆解，选一个商品作为优化对象；② 从标题、主图、详情页、定价四个维度逐一提出优化建议；③ 每项建议说明预期效果和验证方式。',
          '4–5 小时',
          '商品优化方案（含优化前后对比）',
          '从标题、主图、详情页、定价四个维度给出了具体优化建议',
          '运营优化、方案设计、效果预估',
          '如果不想写正式方案，做一页简单的"优化建议表"：左边列现状问题，右边列优化建议和预期效果。')}
        ${tc(4, '作品集 + 简历',
          '整理所有产出为作品集，修改简历并开始投递。',
          '操作步骤：① 整理竞品分析表 + 数据拆解练习 + 优化方案为作品集 PDF；② 用数据化语言描述你的分析过程和优化建议，突出"基于数据分析提出优化建议，预期带来 X% 的提升"；③ 修改简历，列出目标电商公司和岗位，开始投递。',
          '5–6 小时',
          'PDF 作品集 + 更新简历 + 投递清单',
          '作品集展示了从数据到决策的完整思路，简历中有量化成果',
          '作品整理、数据化表达、求职策略',
          '如果你还没有做过完整的竞品分析，用第 1 周的竞品分析表作为核心项目写入作品集和简历即可。')}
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

// ========== showScreen 增强：统一任务页自动渲染 ==========
const originalShowScreen = showScreen;
showScreen = function(id) {
  originalShowScreen(id);
  if (id === 'screen-task-unified') {
    renderUnifiedTask();
  }
};
