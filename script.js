/* ===== 方向感 — 主逻辑 ===== */
'use strict';
const BUILD_VERSION = '20260720-r2';
console.log('[build]', BUILD_VERSION, document.currentScript?.src);
window.__DS_BUILD__ = BUILD_VERSION;

// ========== 全局状态 ==========
const state = {
  apiKey: '', // deprecated: 现在由后端代理管理
  voiceMeta: null, // {inputMethod, voiceDuration, originalTranscript, transcriptEdited}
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
const ROLE_KEYS = ['pm', 'project', 'content', 'ecommerce', 'uxr', 'growth'];
const ROLE_NAMES = {
  pm: '产品经理', project: '项目经理', content: '内容运营', ecommerce: '电商运营',
  uxr: '用户研究', growth: '增长运营'
};
const ROLE_NAMES_EN = {
  pm: 'Product Manager', project: 'Project Manager', content: 'Content Strategist', ecommerce: 'E-commerce Operator',
  uxr: 'UX Researcher', growth: 'Growth Marketer'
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

  uxr: {
    role:'用户研究', version:'v1.0',
    core_tasks:['设计用户研究方案','执行用户访谈和可用性测试','分析用户行为数据','提炼用户洞察和体验问题','与产品和设计团队协作推动体验优化'],
    dimensions:[
      { name:'研究设计', weight:0.18, desc:'能根据问题选择合适的研究方法', observables:['区分探索性研究和验证性研究','根据问题类型选择访谈/问卷/测试等方法'], antisignals:['所有问题都用同一种方法'] },
      { name:'用户共情', weight:0.18, desc:'能深入理解用户行为背后的动机和情感', observables:['追问行为背后的原因而非表面现象','区分用户说的和实际做的'], antisignals:['只记录用户说了什么不分析为什么'] },
      { name:'数据分析', weight:0.14, desc:'能从定性定量数据中提取有效洞察', observables:['从访谈记录中提炼共性问题','结合行为数据和态度数据做判断'], antisignals:['只看数据不理解用户故事'] },
      { name:'洞察传达', weight:0.14, desc:'能将研究发现转化为团队可执行的建议', observables:['用具体用户故事说明问题','区分问题严重程度并提出优先级'], antisignals:['报告很长但没有人知道该做什么'] },
      { name:'沟通协作', weight:0.12, desc:'与产品、设计、开发团队有效协作', observables:['理解不同角色的需求和约束','推动研究洞察落地到产品方案'], antisignals:['研究做完就结束不关心落地'] },
      { name:'方法灵活', weight:0.12, desc:'在时间和资源限制下选择最有效的方法', observables:['在正式研究和快速测试之间做权衡','能用低成本方法获取初步洞察'], antisignals:['坚持必须用最严谨的方法才能下结论'] },
      { name:'持续学习', weight:0.12, desc:'对用户行为和体验保持持续好奇心', observables:['主动观察和记录日常用户行为','建立对目标用户的长期理解'], antisignals:['只在做项目时才想起用户'] }
    ],
    pressures:['研究时间被压缩','研究结论与团队直觉冲突','用户说的和数据显示的矛盾'],
    entry_skills:['能设计简单的访谈提纲','能撰写清晰的调研报告','了解基础的可用性测试方法'],
    tools:['Notion/语雀（研究文档）','问卷星/腾讯问卷','Lookback/UserTesting','Excel（数据分析）','Miro（协作白板）'],
    unsuitable:['对和人深入交流感到消耗','追求唯一正确答案','不愿在不确定中做判断']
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
  },
growth: {
    role:'增长运营', version:'v1.0',
    core_tasks:['制定用户增长策略','策划和执行增长实验','分析用户获取和留存数据','管理投放和渠道','优化转化漏斗'],
    dimensions:[
      { name:'增长思维', weight:0.18, desc:'理解增长的底层逻辑和核心杠杆', observables:['关注AARRR等增长模型','区分不同增长阶段的策略重点'], antisignals:['所有增长问题都用投放解决'] },
      { name:'实验设计', weight:0.18, desc:'能用A/B测试等方法验证增长假设', observables:['提出可验证的增长假设','每次只改变一个变量','区分相关性和因果性'], antisignals:['同时改多个条件无法判断什么有效'] },
      { name:'数据分析', weight:0.16, desc:'通过数据分析找到增长机会', observables:['拆解用户行为漏斗定位瓶颈','关注留存和LTV而非只看新增'], antisignals:['只看总量不看转化率','不区分渠道质量'] },
      { name:'渠道理解', weight:0.14, desc:'了解不同增长渠道的特点和适用场景', observables:['区分付费/自然/社交/内容渠道的优劣','根据产品阶段选择渠道策略'], antisignals:['所有预算投一个渠道'] },
      { name:'内容营销', weight:0.12, desc:'通过内容驱动用户获取和转化', observables:['策划能带来自然流量的内容','理解SEO和社交传播的基本逻辑'], antisignals:['认为内容和增长无关'] },
      { name:'创意策划', weight:0.12, desc:'策划有传播力的增长活动和创意', observables:['活动设计有明确的转化路径','从成功案例中学习并适配'], antisignals:['活动只追求曝光不追求转化'] },
      { name:'快速迭代', weight:0.10, desc:'用最小成本快速验证增长假设', observables:['先用低成本方式验证再放大','对失败实验坦然接受并记录学习'], antisignals:['追求完美方案迟迟不测试'] }
    ],
    pressures:['增长目标的持续压力','渠道成本上升','实验结果不显著时的挫败感'],
    entry_skills:['理解基础转化漏斗','能用Excel做数据对比和趋势分析','对至少一个增长渠道有基础了解'],
    tools:['百度/腾讯广告平台','巨量引擎/千川','Google Analytics','Excel/飞书表格','Canva（素材制作）'],
    unsuitable:['不喜欢和数据打交道','对营销和转化缺乏兴趣','追求稳定可预测的工作节奏']
  },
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

// ========== 岗位数据库 ==========
const JOB_DATABASE = {
  pm: {
    name:'产品经理', category:'产品', updated:'2026-07',
    overview:'产品经理负责定义产品方向、设计功能方案，并协调设计、开发、运营团队将产品落地。核心是"做正确的事"——在有限资源下判断什么功能最值得做。',
    daily:['分析用户反馈和数据，发现产品问题与机会','撰写需求文档（PRD），定义功能和验收标准','与设计师沟通交互方案，与开发评审技术可行性','跟进开发进度，解决实现过程中的需求疑问','上线后跟踪数据表现，判断是否达到预期'],
    competencies:['需求分析与问题定义','用户研究（访谈、问卷、可用性测试）','功能设计与流程梳理','优先级判断与版本规划','数据分析和 A/B 测试','跨团队沟通协作'],
    entrySkills:['能用清晰的结构化语言描述需求','能画简单的流程图表达用户操作路径','能用 Excel 做基础数据对比分析','了解至少一个原型工具的基础操作'],
    tools:['Figma / 墨刀（原型）','Notion / 语雀（文档协作）','Excel / 飞书表格（数据分析）','XMind（思维导图）','TAPD / Jira（需求管理）'],
    careerPath:['初级产品经理 / 产品助理 → 产品经理 → 高级产品经理 → 产品总监 / 产品负责人'],
    pressures:['多方需求冲突时难以取舍','信息不完整时必须做决策','方案上线后数据不好看','频繁沟通带来的时间碎片化'],
    suitableBg:['不限专业。常见背景：计算机、设计、心理学、商科、文科均有成功转型案例'],
    unsuitable:['不愿在模糊条件下做判断','对与人高频沟通感到消耗','只对技术实现感兴趣，不关注意义'],
    salaryNote:'数据来自公开招聘信息及行业报告，2026 年一线城市参考范围。实际薪酬因公司、行业、个人背景差异较大。',
    salary:{ junior:'10K-18K', mid:'18K-30K', senior:'30K-50K+' },
    source:'参考来源：各招聘平台公开 JD、人人都是产品经理社区、行业薪酬报告'
  },
  project: {
    name:'项目经理', category:'管理', updated:'2026-07',
    overview:'项目经理负责将模糊目标转化为可执行的计划，协调资源、管理风险、推动团队按时交付。核心是"把事做成"——在约束条件下协调多方达成目标。',
    daily:['制定和更新项目计划与里程碑','组织项目同步会议，对齐各方进度','识别和跟踪项目风险，准备预案','协调跨团队资源，解决阻塞','向相关方汇报项目状态和变更'],
    competencies:['目标拆解与计划制定','进度跟踪与偏差管理','风险识别与预案设计','资源协调与冲突处理','干系人沟通与期望管理'],
    entrySkills:['能用甘特图或看板展示项目计划','能写清晰的项目周报和会议纪要','能组织有效的多人同步会议','了解基础的项目管理方法论'],
    tools:['Notion / 飞书（项目文档）','Trello / Teambition（看板管理）','Microsoft Project / OmniPlan（甘特图）','Jira（技术项目管理）','Excel / 飞书表格（进度跟踪）'],
    careerPath:['项目助理 / 项目协调 → 项目经理 → 高级项目经理 → PMO 负责人 / 项目总监'],
    pressures:['项目延期时的多方施压','各方利益冲突难以调和','信息不透明导致的意外风险','频繁会议和沟通带来的疲劳'],
    suitableBg:['不限专业。工程、管理、商科背景较常见，但沟通和统筹能力比专业更重要'],
    unsuitable:['不喜欢频繁跟进和主动沟通','对不确定性感到焦虑而无法行动','偏好独立工作而非协调他人'],
    salaryNote:'数据来自公开招聘信息及行业报告，2026 年一线城市参考范围。',
    salary:{ junior:'10K-16K', mid:'16K-28K', senior:'28K-45K+' },
    source:'参考来源：PMI 中国、各招聘平台公开 JD、项目管理社区'
  },
  content: {
    name:'内容运营', category:'运营', updated:'2026-07',
    overview:'内容运营负责规划、创作和管理面向用户的内容，通过内容吸引、留存和转化目标受众。核心是"让对的内容被对的人看到"——理解用户需求和平台规则，持续产出有效内容。',
    daily:['策划选题和内容方向，维护选题库','创作或协调创作图文、短视频、直播等内容','分析内容数据（曝光、点击、收藏、转化）','研究目标受众的内容偏好和消费习惯','关注平台规则变化和竞品内容策略'],
    competencies:['用户洞察与受众分析','选题策划与内容判断','标题和文案写作','数据分析和内容复盘','平台规则理解和运用'],
    entrySkills:['能写出清晰有吸引力的标题和文案','能分析一条内容的优点和不足','能用 Canva/剪映等工具制作基础内容','理解至少一个内容平台的基本规则'],
    tools:['Canva / 创客贴（制图）','剪映 / Premiere（视频编辑）','微信公众号后台 / 小红书创作中心','新榜 / 蝉妈妈（数据平台）','Notion（选题库管理）'],
    careerPath:['内容运营专员 → 内容运营经理 → 内容策略负责人 → 内容总监'],
    pressures:['内容效果不稳定的归因困难','追热点与做深度的时间矛盾','创意枯竭和持续输出的压力','平台算法变化带来的不确定性'],
    suitableBg:['不限专业。新闻传播、中文、广告、市场营销较常见，但对内容的感觉比专业更重要'],
    unsuitable:['对文字和创作缺乏兴趣','追求结果完全可量化','不愿意持续学习和适应平台变化'],
    salaryNote:'数据来自公开招聘信息及行业报告，2026 年一线城市参考范围。',
    salary:{ junior:'9K-15K', mid:'15K-25K', senior:'25K-40K+' },
    source:'参考来源：新榜、各招聘平台公开 JD、运营研究社'
  },

  uxr: {
    role:'用户研究', version:'v1.0',
    core_tasks:['设计用户研究方案','执行用户访谈和可用性测试','分析用户行为数据','提炼用户洞察和体验问题','与产品和设计团队协作推动体验优化'],
    dimensions:[
      { name:'研究设计', weight:0.18, desc:'能根据问题选择合适的研究方法', observables:['区分探索性研究和验证性研究','根据问题类型选择访谈/问卷/测试等方法'], antisignals:['所有问题都用同一种方法'] },
      { name:'用户共情', weight:0.18, desc:'能深入理解用户行为背后的动机和情感', observables:['追问行为背后的原因而非表面现象','区分用户说的和实际做的'], antisignals:['只记录用户说了什么不分析为什么'] },
      { name:'数据分析', weight:0.14, desc:'能从定性定量数据中提取有效洞察', observables:['从访谈记录中提炼共性问题','结合行为数据和态度数据做判断'], antisignals:['只看数据不理解用户故事'] },
      { name:'洞察传达', weight:0.14, desc:'能将研究发现转化为团队可执行的建议', observables:['用具体用户故事说明问题','区分问题严重程度并提出优先级'], antisignals:['报告很长但没有人知道该做什么'] },
      { name:'沟通协作', weight:0.12, desc:'与产品、设计、开发团队有效协作', observables:['理解不同角色的需求和约束','推动研究洞察落地到产品方案'], antisignals:['研究做完就结束不关心落地'] },
      { name:'方法灵活', weight:0.12, desc:'在时间和资源限制下选择最有效的方法', observables:['在正式研究和快速测试之间做权衡','能用低成本方法获取初步洞察'], antisignals:['坚持必须用最严谨的方法才能下结论'] },
      { name:'持续学习', weight:0.12, desc:'对用户行为和体验保持持续好奇心', observables:['主动观察和记录日常用户行为','建立对目标用户的长期理解'], antisignals:['只在做项目时才想起用户'] }
    ],
    pressures:['研究时间被压缩','研究结论与团队直觉冲突','用户说的和数据显示的矛盾'],
    entry_skills:['能设计简单的访谈提纲','能撰写清晰的调研报告','了解基础的可用性测试方法'],
    tools:['Notion/语雀（研究文档）','问卷星/腾讯问卷','Lookback/UserTesting','Excel（数据分析）','Miro（协作白板）'],
    unsuitable:['对和人深入交流感到消耗','追求唯一正确答案','不愿在不确定中做判断']
  },

  uxr: {
    name:'用户研究', category:'设计/研究', updated:'2026-07',
    overview:'用户研究员通过访谈、问卷、可用性测试等方法深入了解用户需求、行为和痛点，为产品设计提供洞察。核心是理解用户——用严谨的方法获取真实用户声音，帮助团队做正确的产品决策。',
    daily:['设计用户研究方案（访谈/问卷/测试）','招募用户并执行研究','分析定性和定量数据','撰写研究报告和用户画像','与产品和设计团队沟通洞察'],
    competencies:['研究设计与方法选择','深度访谈和观察','数据分析（定性+定量）','洞察提炼和报告撰写','跨团队沟通和推动'],
    entrySkills:['能设计简单的访谈提纲','能撰写结构化的调研报告','了解基础的可用性测试方法','对人类行为和心理有好奇心'],
    tools:['Notion/语雀（研究文档）','问卷星/腾讯问卷','Lookback/UserTesting','Miro/FigJam（协作）','Excel/飞书表格（数据分析）'],
    careerPath:['用户研究助理/实习 → 用户研究员 → 高级用户研究员 → 研究总监'],
    pressures:['研究时间被压缩','研究结论与团队直觉冲突','用户说的和实际行为不一致'],
    suitableBg:'不限专业。心理学、社会学、人类学、设计背景较常见，但共情能力和分析能力比专业更重要',
    unsuitable:['对和人深入交流感到消耗','追求唯一正确答案','不愿在不确定中做判断'],
    salaryNote:'数据来自公开招聘信息，2026年一线城市参考。',
    salary:{ junior:'10K-16K', mid:'16K-28K', senior:'28K-45K+' },
    source:'参考来源：UXR 社区、各招聘平台 JD、用户体验行业协会'
  },
  ecommerce: {
    name:'电商运营', category:'运营', updated:'2026-07',
    overview:'电商运营负责商品的线上销售和店铺管理，通过优化商品呈现、策划促销活动和分析运营数据来提升转化和销售。核心是"让商品卖得更好"——用数据驱动每一个运营决策。',
    daily:['监控店铺核心数据（访客、转化、客单价）','优化商品标题、主图、详情页','策划和执行促销活动','分析竞品动态和市场趋势','管理库存、定价和用户评价'],
    competencies:['数据分析和指标拆解','商品卖点提炼和页面优化','促销活动策划和执行','竞品调研和市场判断','用户决策心理理解'],
    entrySkills:['能用 Excel 做基础数据对比和趋势分析','能写出有吸引力的商品标题和卖点','理解基础转化漏斗概念','了解至少一个电商平台的后台操作'],
    tools:['千牛 / 生意参谋（淘宝运营）','拼多多商家版 / 抖音电商后台','Canva（主图和详情页）','Excel / 飞书表格（数据分析）','蝉妈妈 / 多多情报通（竞品分析）'],
    careerPath:['电商运营专员 → 电商运营主管 → 电商运营经理 → 电商总监'],
    pressures:['转化率波动的归因困难','平台规则频繁变化','低价竞争与利润平衡','活动期间的密集工作节奏'],
    suitableBg:['不限专业。电子商务、市场营销、商科较常见，数据分析能力和执行力比专业更重要'],
    unsuitable:['不喜欢与数据打交道','追求一次做对的完美主义','对销售和转化缺乏兴趣'],
    salaryNote:'数据来自公开招聘信息及行业报告，2026 年一线城市参考范围。',
    salary:{ junior:'9K-14K', mid:'14K-24K', senior:'24K-40K+' },

  growth: {
    name:'增长运营', category:'运营', updated:'2026-07',
    overview:'增长运营负责通过数据驱动的实验和策略，提升产品的用户获取、激活、留存和转化。核心是用实验找到增长杠杆——在有限资源下通过快速测试找到最有效的增长方式。',
    daily:['分析用户增长数据，定位漏斗瓶颈','策划和设计A/B测试实验','管理投放预算和渠道效果','策划增长活动和内容营销','追踪行业增长案例和策略'],
    competencies:['增长模型和漏斗分析','A/B测试实验设计','渠道管理和投放优化','数据分析和归因','创意策划和文案'],
    entrySkills:['理解基础转化漏斗和AARRR模型','能用Excel做数据对比和趋势分析','对至少一个增长渠道有基础了解','有实验精神，愿意快速试错'],
    tools:['巨量引擎/千川','百度/腾讯广告平台','Google Analytics','Excel/飞书表格','Canva（素材制作）'],
    careerPath:['增长运营专员 → 增长运营经理 → 增长负责人 → 增长总监/CMO'],
    pressures:['增长目标的持续压力','渠道成本上升','实验结果不显著时的挫败感'],
    suitableBg:'不限专业。市场营销、商科、数据分析背景较常见，数据驱动思维比专业更重要',
    unsuitable:['不喜欢和数据打交道','对营销和转化缺乏兴趣','追求稳定可预测的工作节奏'],
    salaryNote:'数据来自公开招聘信息，2026年一线城市参考。',
    salary:{ junior:'10K-16K', mid:'16K-30K', senior:'30K-50K+' },
    source:'参考来源：各招聘平台 JD、增长黑客社区、行业薪酬报告'
  },
    source:'参考来源：各电商平台商家社区、招聘平台公开 JD、电商运营社群'
  }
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

// ========== 项目经理自选任务 ×3 ==========
const PROJECT_SELECTABLE_TASKS = [
  {
    id: 'proj_priority',
    title: '项目排期冲突',
    tagline: '多个任务争抢有限资源，你如何取舍和重新排期',
    color: '#d97706',
    steps: [
      { id:1, type:'cards_info', title:'背景',
        cards:[
          { title:'任务A：Bug 修复', desc:'影响 15% 的付费用户，不修会导致客诉升级', effort:'开发量：3 天', risk:'继续延期可能引发公关问题' },
          { title:'任务B：新功能上线', desc:'已对外承诺上线日期，延期会失信于用户', effort:'开发量：5 天', risk:'已投入 80% 的工作量' },
          { title:'任务C：技术债清理', desc:'不解决会导致后续开发效率持续下降', effort:'开发量：4 天', risk:'短期无直接业务影响' }
        ]
      },
      { id:2, type:'single_select', question:'团队只有 7 天开发资源。你觉得哪个必须优先完成？',
        options:[
          { value:'A', label:'任务A：Bug 修复 —— 影响付费用户，不能拖' },
          { value:'B', label:'任务B：新功能 —— 已经承诺了，必须守约' },
          { value:'C', label:'任务C：技术债 —— 长期看最划算' }
        ]
      },
      { id:3, type:'resource_allocate', total:7,
        question:'你有 7 天开发预算。请分配：',
        options:[
          { value:'A', label:'任务A：Bug 修复', min:0, max:7, unit:'天' },
          { value:'B', label:'任务B：新功能', min:0, max:7, unit:'天' },
          { value:'C', label:'任务C：技术债', min:0, max:7, unit:'天' }
        ]
      },
      { id:4, type:'new_info',
        infoHTML:'<strong>📊 新增信息：</strong>任务A 的产品负责人表示"如果这周不修，下周一客户要集体投诉"。同时任务B 的市场负责人说"可以发公告推迟一周，但不能再晚"。',
        question:'这个信息是否改变你的分配？',
        options:[
          { value:'adjust', label:'调整 —— 优先修 Bug，新功能发公告推迟', subInput:true, subPlaceholder:'简述你的新分配方案' },
          { value:'keep', label:'不调整 —— 我坚持原有判断', subInput:true, subPlaceholder:'简述为什么原方案仍然最优' }
        ]
      },
      { id:5, type:'text', question:'请解释你的最终排期逻辑：为什么这样分配？放弃的部分如何管理风险？', minChars:30, placeholder:'说明你的排期逻辑……' }
    ]
  },
  {
    id: 'proj_risk',
    title: '风险预案',
    tagline: '识别项目中的潜在风险并制定应对策略',
    color: '#dc2626',
    steps: [
      { id:1, type:'multi_select', maxSelect:3,
        question:'一个 4 周后上线的项目，你认为哪些是需要优先关注的风险？（选 3 个）',
        options:[
          { value:'scope', label:'需求范围不明确，可能中途变更' },
          { value:'resource', label:'关键开发人员可能被其他项目抽调' },
          { value:'dependency', label:'依赖的第三方 API 文档不完整' },
          { value:'quality', label:'测试时间不足，上线质量难以保证' },
          { value:'stakeholder', label:'多个需求方意见不统一' },
          { value:'timeline', label:'4 周周期本身偏紧' }
        ]
      },
      { id:2, type:'sort', question:'按风险的严重程度从高到低排列你选择的 3 个风险：',
        options:[
          { value:'scope', label:'需求范围不明确' },
          { value:'resource', label:'关键人员被抽调' },
          { value:'dependency', label:'第三方 API 不完整' },
          { value:'quality', label:'测试时间不足' },
          { value:'stakeholder', label:'多方意见不统一' },
          { value:'timeline', label:'周期偏紧' }
        ]
      },
      { id:3, type:'single_select', question:'对于排第一的风险，你的应对策略是？',
        options:[
          { value:'prevent', label:'主动预防 —— 提前采取措施降低发生概率' },
          { value:'mitigate', label:'减轻影响 —— 接受可能发生但减少损失' },
          { value:'contingency', label:'应急预案 —— 发生后再启动备选方案' },
          { value:'accept', label:'接受风险 —— 评估后认为影响可控' }
        ]
      },
      { id:4, type:'text', question:'请描述你的风险管理思路：为什么这样排优先级？第一风险的应对措施具体是什么？', minChars:30, placeholder:'说明你的风险管理思路……' }
    ]
  },
  {
    id: 'proj_communication',
    title: '跨团队沟通',
    tagline: '处理多方信息不对称和利益冲突',
    color: '#7c3aed',
    steps: [
      { id:1, type:'cards_info', title:'背景',
        cards:[
          { title:'设计团队', desc:'认为开发团队在评审时没有认真看交互细节，现在临近上线才提问题' },
          { title:'开发团队', desc:'表示设计稿改了 3 版，每次改动都没有同步影响范围' },
          { title:'运营团队', desc:'已按原定上线时间准备了推广物料，无法接受延期' }
        ]
      },
      { id:2, type:'single_select', question:'你会先找谁聊？',
        options:[
          { value:'dev', label:'开发团队 —— 先搞清楚技术层面的实际情况' },
          { value:'design', label:'设计团队 —— 了解交互细节和设计决策背景' },
          { value:'ops', label:'运营团队 —— 确认推广物料的时间弹性和底线' },
          { value:'all', label:'三方一起 —— 开一个短会，当面对齐信息' }
        ]
      },
      { id:3, type:'classify',
        question:'以下 6 个问题，请归类到三个处理阶段：',
        categories:[
          { id:'now', label:'🔴 今天必须解决', desc:'不解决无法推进' },
          { id:'week', label:'🟡 本周内解决', desc:'影响效率但不阻塞' },
          { id:'later', label:'⚪ 事后复盘', desc:'流程改进，不紧急' }
        ],
        items:['设计稿变更流程不规范','开发未及时反馈技术限制','运营是否需要调整推广时间','交互细节需要重新评审','团队成员之间缺乏定期同步机制','本次延期的责任归属']
      },
      { id:4, type:'text', question:'请说明你的处理思路：核心问题是什么？你如何推动各方达成一致？', minChars:30, placeholder:'说明你的处理思路……' }
    ]
  }
];

// ========== 内容运营自选任务 ×3 ==========
const CONTENT_SELECTABLE_TASKS = [
  {
    id: 'content_topic',
    title: '选题策略',
    tagline: '基于数据判断内容方向，规划选题优先级',
    color: '#0891b2',
    steps: [
      { id:1, type:'cards_info', title:'账号数据',
        cards:[
          { title:'近期表现', desc:'干货教程类平均收藏率 8.2%；观点类平均收藏率 3.1%；热点类曝光高但收藏率仅 1.5%' },
          { title:'粉丝画像', desc:'65% 是 1-3 年职场经验；最活跃时段为工作日 20:00-22:00；留言高频词：实用、落地、模板' },
          { title:'竞品动向', desc:'同类账号近期在增加"工具推荐"和"真实案例拆解"类内容，互动率上升明显' }
        ]
      },
      { id:2, type:'multi_select', maxSelect:3,
        question:'基于以上数据，你接下来两周优先做哪类选题？（选 3 个）',
        options:[
          { value:'tutorial', label:'干货教程 —— 收藏率高，粉丝偏好' },
          { value:'case_study', label:'真实案例拆解 —— 竞品验证有效' },
          { value:'tool', label:'工具推荐 —— 新方向，可能差异化' },
          { value:'opinion', label:'观点评论 —— 曝光高但转化弱' },
          { value:'template', label:'模板/资源分享 —— 留言高频词' },
          { value:'hotspot', label:'追热点 —— 曝光最大化' }
        ]
      },
      { id:3, type:'sort', question:'把你选择的 3 类选题按优先级从高到低排列：',
        options:[
          { value:'tutorial', label:'干货教程' },{ value:'case_study', label:'真实案例拆解' },
          { value:'tool', label:'工具推荐' },{ value:'opinion', label:'观点评论' },
          { value:'template', label:'模板/资源分享' },{ value:'hotspot', label:'追热点' }
        ]
      },
      { id:4, type:'new_info',
        infoHTML:'<strong>📊 新增反馈：</strong>上周发了 2 篇干货教程，其中 1 篇收藏率冲到了 12%，但留言只有 3 条。另一篇观点类文章留言 45 条但收藏率仅 2%。',
        question:'这个发现是否影响你的选题策略？',
        options:[
          { value:'yes', label:'有影响 —— 我需要平衡收藏和互动，调整选题搭配', subInput:true, subPlaceholder:'简述你如何调整' },
          { value:'no', label:'不影响 —— 我坚持原策略', subInput:true, subPlaceholder:'简述为什么' }
        ]
      },
      { id:5, type:'text', question:'请说明你的选题策略：为什么选这些方向？如何平衡数据指标和内容价值？', minChars:30, placeholder:'说明你的选题策略……' }
    ]
  },
  {
    id: 'content_headline',
    title: '标题优化',
    tagline: '分析标题数据，判断什么风格更有效',
    color: '#059669',
    steps: [
      { id:1, type:'single_select', question:'一篇关于"如何写好周报"的文章，以下 4 个标题你选哪个？',
        options:[
          { value:'A', label:'「写好周报的 5 个方法」—— 明确数字，直接告知内容' },
          { value:'B', label:'「你的周报为什么没人看？」—— 制造悬念，引发好奇' },
          { value:'C', label:'「入职 3 年，我靠周报被老板记住了」—— 故事感，利益导向' },
          { value:'D', label:'「周报模板分享｜即拿即用」—— 强调实用和效率' }
        ]
      },
      { id:2, type:'cards_info', title:'发布 3 天后的数据',
        cards:[
          { title:'标题 A（5 个方法）', desc:'曝光 8200 · 点击率 4.1% · 收藏率 7.3% · 分享率 1.1%' },
          { title:'标题 B（为什么没人看）', desc:'曝光 13600 · 点击率 8.7% · 收藏率 3.2% · 分享率 2.8%' },
          { title:'标题 C（被老板记住）', desc:'曝光 7800 · 点击率 6.2% · 收藏率 5.8% · 分享率 4.5%' },
          { title:'标题 D（模板分享）', desc:'曝光 6100 · 点击率 3.8% · 收藏率 11.2% · 分享率 6.1%' }
        ]
      },
      { id:3, type:'single_select', question:'如果你的目标是"涨粉"，你会持续用哪种标题风格？',
        options:[
          { value:'B', label:'B 或 C —— 高点击率和高分享率带来新用户' },
          { value:'D', label:'D —— 高收藏和高分享说明实用价值强，口口相传' },
          { value:'hybrid', label:'组合策略 —— 用 B/C 引流，用 D 留住人' }
        ]
      },
      { id:4, type:'text', question:'请解释你的标题策略：不同类型的标题适合什么目标？数据中哪个发现最让你意外？', minChars:30, placeholder:'说明你的标题策略……' }
    ]
  },
  {
    id: 'content_calendar',
    title: '内容日历',
    tagline: '为一个知识类账号规划月度内容排期',
    color: '#4f46e5',
    steps: [
      { id:1, type:'resource_allocate', total:12,
        question:'你负责一个账号的月度内容（共 12 篇）。请分配内容类型：',
        options:[
          { value:'tutorial', label:'干货教程（长文，制作耗时）', min:0, max:12, unit:'篇' },
          { value:'short', label:'短图文/快讯（轻量，高频）', min:0, max:12, unit:'篇' },
          { value:'interactive', label:'互动话题（UGC 征集/投票）', min:0, max:12, unit:'篇' },
          { value:'case', label:'案例拆解（深度，需要调研）', min:0, max:12, unit:'篇' }
        ]
      },
      { id:2, type:'single_select', question:'这个账号的核心指标是关注转化率。你的发布节奏是？',
        options:[
          { value:'even', label:'均匀分布 —— 每周 3 篇，稳定更新' },
          { value:'burst', label:'集中爆发 —— 每周 1-2 篇深度长文 + 周末互动' },
          { value:'hybrid', label:'混合节奏 —— 工作日短图文，周末深度长文' }
        ]
      },
      { id:3, type:'text', question:'请说明你的内容日历逻辑：为什么这样分配内容类型和发布节奏？预期效果是什么？', minChars:30, placeholder:'说明你的日历规划逻辑……' }
    ]
  }
];

// ========== 电商运营自选任务 ×3 ==========
const ECOMMERCE_SELECTABLE_TASKS = [
  {
    id: 'ecom_diagnosis',
    title: '商品诊断',
    tagline: '分析一个低转化商品的症结所在',
    color: '#ea580c',
    steps: [
      { id:1, type:'cards_info', title:'商品数据',
        cards:[
          { title:'保温杯 X-200', desc:'价格：89 元（同类均价 65-120）| 月访问：4200 | 月成交：38 单 | 转化率：0.9%（店铺平均 3.2%）' },
          { title:'流量来源', desc:'搜索 62%（关键词：保温杯、大容量）| 推荐 28% | 直接 10%' },
          { title:'页面数据', desc:'平均停留：22 秒（店铺平均 48 秒）| 跳失率：71% | 加购率：2.1%' }
        ]
      },
      { id:2, type:'multi_select', maxSelect:3,
        question:'从数据来看，你觉得最可能的问题是什么？（选 3 个）',
        options:[
          { value:'price', label:'价格 —— 89 元定位尴尬，不高不低' },
          { value:'main_image', label:'主图 —— 不够吸引人点击' },
          { value:'detail', label:'详情页 —— 信息不足以说服下单' },
          { value:'reviews', label:'评价 —— 差评或评价太少' },
          { value:'traffic', label:'流量质量 —— 搜索进来的人不是目标用户' },
          { value:'competition', label:'竞品 —— 同价位有更好的选择' }
        ]
      },
      { id:3, type:'single_select', question:'你优先优化哪个环节？',
        options:[
          { value:'detail', label:'重做详情页 —— 用户停留时间只有一半，说明内容吸引力不足' },
          { value:'main_image', label:'换主图测试 —— 搜索流量占比高，主图决定点击率' },
          { value:'price', label:'调整价格或促销 —— 直接刺激转化' }
        ]
      },
      { id:4, type:'new_info',
        infoHTML:'<strong>📊 补充信息：</strong>翻看评价发现 38 条评价中 6 条提到"盖子密封不紧"，2 条提到"实物颜色和图片有差异"。竞品同款卖 79 元，转化率 5.1%。',
        question:'这改变了你的判断吗？',
        options:[
          { value:'yes', label:'改变 —— 产品本身有问题，优化页面不如先解决品控', subInput:true, subPlaceholder:'简述你的新方案' },
          { value:'no', label:'不改变 —— 我仍然坚持优先优化页面/价格', subInput:true, subPlaceholder:'简述为什么' }
        ]
      },
      { id:5, type:'text', question:'请给出你的诊断结论和优化方案：核心问题是什么？第一步做什么？预期效果？', minChars:30, placeholder:'说明你的诊断结论……' }
    ]
  },
  {
    id: 'ecom_promotion',
    title: '促销设计',
    tagline: '用有限预算设计一场促销活动',
    color: '#dc2626',
    steps: [
      { id:1, type:'single_select', question:'店铺月销售额 10 万，你有一笔 1.5 万的促销预算。目标是把月销提升到 13 万。你会选哪种促销形式？',
        options:[
          { value:'discount', label:'满减 —— 满 200 减 30，直接刺激客单价' },
          { value:'bundle', label:'组合套餐 —— 保温杯+杯套+清洁刷 打包价 99 元（原价 129）' },
          { value:'coupon', label:'发券 —— 1000 张 20 元无门槛券，限时领取' },
          { value:'flash', label:'限时秒杀 —— 挑 2 款引流款 5 折，限量 50 件' }
        ]
      },
      { id:2, type:'resource_allocate', total:15000,
        question:'你有 15000 元预算，请分配：',
        options:[
          { value:'discount_cost', label:'直接让利（满减/折扣成本）', min:0, max:15000, unit:'元' },
          { value:'promo_fee', label:'平台推广费（买流量）', min:0, max:15000, unit:'元' },
          { value:'creative', label:'物料制作（海报/短视频）', min:0, max:15000, unit:'元' },
          { value:'kol', label:'达人合作（佣金+坑位费）', min:0, max:15000, unit:'元' }
        ]
      },
      { id:3, type:'new_info',
        infoHTML:'<strong>📊 竞品动态：</strong>同品类头部店铺同时段推出了"买一送一"活动，直接冲击你的价格带。',
        question:'面对竞品的激进促销，你如何应对？',
        options:[
          { value:'avoid', label:'不正面竞争 —— 差异化自己的促销卖点', subInput:true, subPlaceholder:'简述你的差异化方向' },
          { value:'match', label:'跟进让利 —— 适当增加折扣力度', subInput:true, subPlaceholder:'简述你如何调整预算' },
          { value:'wait', label:'暂不调整 —— 先观察竞品活动效果', subInput:true, subPlaceholder:'简述你的观察指标' }
        ]
      },
      { id:4, type:'text', question:'请说明你的促销策略：为什么选这种形式？预算分配的逻辑？如何衡量活动是否成功？', minChars:30, placeholder:'说明你的促销策略……' }
    ]
  },
  {
    id: 'ecom_pricing',
    title: '库存与定价',
    tagline: '处理库存积压，平衡清仓速度与利润',
    color: '#7c3aed',
    steps: [
      { id:1, type:'cards_info', title:'库存现状',
        cards:[
          { title:'商品 A：夏季运动水壶', desc:'库存 280 件 | 成本 35 元 | 现售价 69 元 | 月销 12 件 | 季节将过' },
          { title:'商品 B：办公桌垫', desc:'库存 150 件 | 成本 22 元 | 现售价 49 元 | 月销 28 件 | 全年可卖' },
          { title:'商品 C：联名款杯子', desc:'库存 80 件 | 成本 45 元 | 现售价 129 元 | 月销 3 件 | 联名热度已过' }
        ]
      },
      { id:2, type:'single_select', question:'商品 A（夏季水壶）库存积压最严重。你的定价策略是？',
        options:[
          { value:'deep_cut', label:'深度折扣 —— 降到 39 元，快速清仓回笼资金' },
          { value:'moderate', label:'温和降价 —— 降到 55 元 + 买二免邮，逐步消化' },
          { value:'bundle', label:'捆绑销售 —— 和水壶配件打包 79 元，提高客单价' },
          { value:'hold', label:'暂不降价 —— 等明年夏季自然恢复销售' }
        ]
      },
      { id:3, type:'sort', question:'三个商品按清仓紧迫性从高到低排列：',
        options:[
          { value:'A', label:'商品 A：夏季水壶（季节性强，库存最多）' },
          { value:'B', label:'商品 B：办公桌垫（销售稳定，压力最小）' },
          { value:'C', label:'商品 C：联名款（热度已过，成本最高）' }
        ]
      },
      { id:4, type:'text', question:'请说明你的库存与定价策略：为什么这样处理每个商品？清仓速度和利润如何平衡？', minChars:30, placeholder:'说明你的策略……' }
    ]
  }
];


const UXR_SELECTABLE_TASKS = [
  { id:'uxr_interview', title:'用户访谈设计', tagline:'设计一份有效的用户访谈方案', color:'#0d9488',
    steps:[
      { id:1, type:'cards_info', title:'背景', cards:[
        { title:'产品现状', desc:'一个协作工具的用户反馈"找不到历史文件"，团队想知道是设计问题还是功能缺失' },
        { title:'资源约束', desc:'只有 1 周时间，没有预算做大规模调研，需要快速产出可执行的洞察' }
      ]},
      { id:2, type:'multi_select', maxSelect:3, question:'你会选择了解哪类用户？（选 3 个）', options:[
        { value:'heavy', label:'高频使用者 —— 每天用，应该最熟悉产品' },
        { value:'light', label:'低频使用者 —— 偶尔用，可能更容易遇到障碍' },
        { value:'churned', label:'流失用户 —— 曾经用过但不用了，可能发现了致命问题' },
        { value:'new', label:'新用户 —— 刚注册不久，第一印象最新鲜' },
        { value:'complaint', label:'投诉过相关问题的用户 —— 有明确痛点' }
      ]},
      { id:3, type:'single_select', question:'访谈时你第一个问题会问什么？', options:[
        { value:'behavior', label:'"上次你找文件大概是什么情况？能带我演示一下吗？" —— 从具体行为入手' },
        { value:'feeling', label:'"找不到文件这件事对你来说有多困扰？" —— 先了解问题严重程度' },
        { value:'expectation', label:'"你理想中应该怎么找到文件？" —— 了解用户预期' }
      ]},
      { id:4, type:'text', question:'请说明你的访谈方案：访谈谁、问什么、为什么这样设计？', minChars:30, placeholder:'说明你的访谈方案……' }
    ]
  },
  { id:'uxr_report', title:'洞察提炼', tagline:'从访谈数据中提炼关键发现和建议', color:'#0891b2',
    steps:[
      { id:1, type:'cards_info', title:'访谈数据', cards:[
        { title:'用户A（高频）', desc:'说"搜索功能还行，但搜索结果排序很奇怪，最新的文件总在后面"' },
        { title:'用户B（低频）', desc:'说"我不知道文件存在哪个文件夹里，每次都要猜"' },
        { title:'用户C（流失）', desc:'说"我换到Notion了，人家的搜索比你们好用多了"' }
      ]},
      { id:2, type:'single_select', question:'三个用户反馈指向不同方向。你最优先处理哪个？', options:[
        { value:'search', label:'搜索排序问题 —— 影响所有用户的基础体验' },
        { value:'organize', label:'文件组织方式 —— 用户不知道文件在哪' },
        { value:'competitive', label:'竞品差距 —— 用户已经在流失' }
      ]},
      { id:3, type:'text', question:'请写一份简短的洞察报告：核心发现是什么？给产品团队的建议？优先级？', minChars:30, placeholder:'写下你的洞察报告……' }
    ]
  },
  { id:'uxr_usability', title:'可用性评估', tagline:'评估一个功能是否易于使用', color:'#4f46e5',
    steps:[
      { id:1, type:'single_select', question:'你要快速评估一个App注册流程的可用性。没有时间和预算做正式测试。你会怎么做？', options:[
        { value:'heuristic', label:'启发式评估 —— 用十条可用性原则逐条检查' },
        { value:'guerrilla', label:'游击测试 —— 在咖啡厅找5个人试用，请他们喝咖啡' },
        { value:'colleague', label:'同事走查 —— 找3个非本团队的同事试用并反馈' }
      ]},
      { id:2, type:'sort', question:'请把以下可用性问题按严重程度从高到低排列：', options:[
        { value:'A', label:'注册按钮在某些手机上被遮挡' },
        { value:'B', label:'验证码等待时间超过30秒' },
        { value:'C', label:'密码规则提示不够清晰' },
        { value:'D', label:'注册成功后没有明确引导下一步' },
        { value:'E', label:'页面配色在阳光下看不清' }
      ]},
      { id:3, type:'text', question:'请说明你对最严重问题的改进建议，以及如何验证改进效果。', minChars:30, placeholder:'说明你的评估和改进建议……' }
    ]
  }
];


const GROWTH_SELECTABLE_TASKS = [
  { id:'growth_funnel', title:'转化漏斗诊断', tagline:'分析用户从注册到活跃的流失原因', color:'#dc2626',
    steps:[
      { id:1, type:'cards_info', title:'产品漏斗数据', cards:[
        { title:'下载→注册', desc:'下载 5000 → 注册 1200（24%）| 行业平均 30-35%' },
        { title:'注册→首次使用', desc:'注册 1200 → 首次使用 480（40%）| 行业平均 55-65%' },
        { title:'首次→第7天留存', desc:'首次使用 480 → 7天留存 72（15%）| 行业平均 20-25%' }
      ]},
      { id:2, type:'single_select', question:'哪个环节最值得优先优化？', options:[
        { value:'reg', label:'下载→注册 —— 转化率低于行业，优化注册流程可能带来最大增量' },
        { value:'activate', label:'注册→首次使用 —— 流失最严重的环节，痛点在激活体验' },
        { value:'retain', label:'首次→7天留存 —— 长期看留存才是最关键的' }
      ]},
      { id:3, type:'multi_select', maxSelect:2, question:'针对注册→首次使用环节，你优先采取什么策略？（选2）', options:[
        { value:'onboarding', label:'优化新手引导 —— 让用户第一眼就知道产品价值' },
        { value:'push', label:'推送提醒 —— 注册后24h未使用则推送' },
        { value:'incentive', label:'首单激励 —— 完成首次使用可获得奖励' },
        { value:'simplify', label:'简化流程 —— 减少注册后的必填信息' }
      ]},
      { id:4, type:'text', question:'请说明你的增长策略：优先级、具体措施、如何衡量效果。', minChars:30, placeholder:'说明你的增长策略……' }
    ]
  },
  { id:'growth_channel', title:'渠道选择', tagline:'在有限预算下选择最有效的增长渠道', color:'#ea580c',
    steps:[
      { id:1, type:'cards_info', title:'渠道选项', cards:[
        { title:'小红书种草', desc:'预算 5000 元 | 预计曝光 5-10万 | 适合年轻女性用户' },
        { title:'知乎内容营销', desc:'预算 3000 元 | 预计曝光 2-5万 | 适合专业/工具类产品' },
        { title:'抖音信息流', desc:'预算 8000 元 | 预计曝光 20-50万 | 用户画像广但精准度低' },
        { title:'社群裂变', desc:'预算 2000 元 | 预计新增 200-500人 | 依赖产品自传播力' }
      ]},
      { id:2, type:'resource_allocate', total:15000,
        question:'你有 15000 元预算，请分配：',
        options:[
          { value:'xhs', label:'小红书种草', min:0, max:15000, unit:'元' },
          { value:'zhihu', label:'知乎内容营销', min:0, max:15000, unit:'元' },
          { value:'douyin', label:'抖音信息流', min:0, max:15000, unit:'元' },
          { value:'shequn', label:'社群裂变', min:0, max:15000, unit:'元' }
        ]
      },
      { id:3, type:'text', question:'请说明你的渠道策略：为什么这样分配？目标是什么？', minChars:30, placeholder:'说明你的渠道策略……' }
    ]
  },
  { id:'growth_retention', title:'留存提升', tagline:'分析用户流失原因，设计召回策略', color:'#7c3aed',
    steps:[
      { id:1, type:'single_select', question:'数据显示用户在注册后第 3 天流失率最高。你会先做什么？', options:[
        { value:'data', label:'分析第3天前后用户行为的差异 —— 留下来的人做了什么？' },
        { value:'interview', label:'联系10个流失用户，了解他们为什么不用了' },
        { value:'competitor', label:'对比竞品的第3天体验，看看别人怎么做的' },
        { value:'quick', label:'先推送一次召回消息，看数据再决定' }
      ]},
      { id:2, type:'sort', question:'以下四个留存策略，按优先级排列：', options:[
        { value:'A', label:'优化 Day1-3 的产品体验，让用户尽早感受到核心价值' },
        { value:'B', label:'在第2天发送个性化推送，提醒用户回来' },
        { value:'C', label:'设计7天打卡活动，用奖励机制延续使用习惯' },
        { value:'D', label:'建立用户社群，通过社交关系提高留存' }
      ]},
      { id:3, type:'text', question:'请说明你的留存策略：核心假设、具体措施、验证指标。', minChars:30, placeholder:'说明你的留存策略……' }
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

  uxr: {
    role:'用户研究', version:'v1.0',
    core_tasks:['设计用户研究方案','执行用户访谈和可用性测试','分析用户行为数据','提炼用户洞察和体验问题','与产品和设计团队协作推动体验优化'],
    dimensions:[
      { name:'研究设计', weight:0.18, desc:'能根据问题选择合适的研究方法', observables:['区分探索性研究和验证性研究','根据问题类型选择访谈/问卷/测试等方法'], antisignals:['所有问题都用同一种方法'] },
      { name:'用户共情', weight:0.18, desc:'能深入理解用户行为背后的动机和情感', observables:['追问行为背后的原因而非表面现象','区分用户说的和实际做的'], antisignals:['只记录用户说了什么不分析为什么'] },
      { name:'数据分析', weight:0.14, desc:'能从定性定量数据中提取有效洞察', observables:['从访谈记录中提炼共性问题','结合行为数据和态度数据做判断'], antisignals:['只看数据不理解用户故事'] },
      { name:'洞察传达', weight:0.14, desc:'能将研究发现转化为团队可执行的建议', observables:['用具体用户故事说明问题','区分问题严重程度并提出优先级'], antisignals:['报告很长但没有人知道该做什么'] },
      { name:'沟通协作', weight:0.12, desc:'与产品、设计、开发团队有效协作', observables:['理解不同角色的需求和约束','推动研究洞察落地到产品方案'], antisignals:['研究做完就结束不关心落地'] },
      { name:'方法灵活', weight:0.12, desc:'在时间和资源限制下选择最有效的方法', observables:['在正式研究和快速测试之间做权衡','能用低成本方法获取初步洞察'], antisignals:['坚持必须用最严谨的方法才能下结论'] },
      { name:'持续学习', weight:0.12, desc:'对用户行为和体验保持持续好奇心', observables:['主动观察和记录日常用户行为','建立对目标用户的长期理解'], antisignals:['只在做项目时才想起用户'] }
    ],
    pressures:['研究时间被压缩','研究结论与团队直觉冲突','用户说的和数据显示的矛盾'],
    entry_skills:['能设计简单的访谈提纲','能撰写清晰的调研报告','了解基础的可用性测试方法'],
    tools:['Notion/语雀（研究文档）','问卷星/腾讯问卷','Lookback/UserTesting','Excel（数据分析）','Miro（协作白板）'],
    unsuitable:['对和人深入交流感到消耗','追求唯一正确答案','不愿在不确定中做判断']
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
  const target = $(`#${id}`);
  if (!target) return;

  // 隐藏前先 blur 旧页面内的焦点元素，避免 aria-hidden 警告
  const ae = document.activeElement;
  if (ae instanceof HTMLElement && ae.closest('.screen') && !target.contains(ae)) {
    ae.blur();
  }

  // 隐藏所有 screen
  $$('.screen').forEach(s => {
    s.classList.remove('active');
    s.style.display = 'none';
    s.hidden = true;
    s.setAttribute('aria-hidden', 'true');
  });

  // 显示目标 screen
  target.classList.add('active');
  target.style.display = '';
  target.hidden = false;
  target.setAttribute('aria-hidden', 'false');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // 切换到非 loading 页时，清理分析动画定时器
  if (id !== 'screen-loading') {
    clearLoadingTimers();
  }
  // 学习路线页和岗位详情页启用桌面宽屏布局
  if (id === 'screen-roadmap' || id === 'screen-job-detail') {
    document.body.classList.add('roadmap-mode');
  } else {
    document.body.classList.remove('roadmap-mode');
  }

  // 将焦点移到新页面的标题或第一个可交互元素
  requestAnimationFrame(() => {
    const heading = target.querySelector('h1, h2, [data-screen-heading]');
    const el = heading || target.querySelector('button:not([disabled]), input:not([disabled]), textarea:not([disabled])');
    if (el instanceof HTMLElement) {
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
      el.focus({ preventScroll: true });
    }
  });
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
  const scores = { pm: 0, project: 0, content: 0, ecommerce: 0, uxr: 0, growth: 0 };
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
      '优化业务数据': 'ecommerce',
      '用户研究和分析': 'uxr',
      '营销和增长策略': 'growth'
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
  // 切换到非文本步骤时清理语音
  VoiceInputManager.stopAll();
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
        return `<div class="sort-item" draggable="true" data-value="${v}" style="display:flex;align-items:center;gap:10px;padding:12px 14px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;font-size:14px;cursor:grab;">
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
    html += `<textarea id="step-text-${step.id}" data-voice-enabled="true" data-voice-field="unified-main" data-voice-max-seconds="90" data-voice-guide="你可以说：你认为问题是什么、你会先做什么、为什么这样选择。" placeholder="${step.placeholder || '请输入你的想法……'}" oninput="var l=this.value.length;var c=document.getElementById('step-char-count-${step.id}');if(c)c.textContent=l;var b=document.getElementById('btn-step-text-${step.id}');if(b)b.disabled=l<${step.minChars};" style="width:100%;height:120px;padding:14px;border:1px solid #e5e7eb;border-radius:10px;font-size:14px;font-family:inherit;line-height:1.7;resize:vertical;"></textarea>
    <div style="margin-top:6px;font-size:12px;color:#94a3b8;text-align:right;"><span id="step-char-count-${step.id}">0</span> / ${step.minChars} 字</div>
    ${voiceStatusHTML('step-text-' + step.id)}
    <p style="font-size:11px;color:#94a3b8;margin-top:4px;">语音仅转换为文字，不会生成或润色你的回答。请检查内容后再提交。</p>
    <button class="btn-primary" style="margin-top:12px;" id="btn-step-text-${step.id}" disabled onclick="confirmTextStep(${step.id},${step.minChars})">确认，完成</button>`;
  }

  html += `</div>`;
  document.getElementById('unified-task-content').innerHTML = html;
  setTimeout(() => setupDragDrop('sort-list'), 50);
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

// 拖拽排序支持
let dragSrcEl = null;
function handleDragStart(e) { dragSrcEl = this; this.style.opacity = '0.4'; e.dataTransfer.effectAllowed = 'move'; }
function handleDragEnter(e) { this.style.borderColor = '#2563eb'; }
function handleDragLeave(e) { this.style.borderColor = '#e5e7eb'; }
function handleDragOver(e) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }
function handleDrop(e) {
  e.stopPropagation();
  this.style.borderColor = '#e5e7eb';
  if (dragSrcEl !== this) {
    const list = this.parentNode;
    const items = [...list.querySelectorAll('.sort-item')];
    const fromIdx = items.indexOf(dragSrcEl);
    const toIdx = items.indexOf(this);
    if (fromIdx < toIdx) list.insertBefore(dragSrcEl, this.nextSibling);
    else list.insertBefore(dragSrcEl, this);
    // 更新序号
    [...list.querySelectorAll('.sort-item')].forEach((el, i) => {
      el.querySelector('span').textContent = (i+1)+'.';
      const btns = el.querySelectorAll('button');
      if (btns.length >= 2) { btns[0].disabled = i === 0; btns[1].disabled = i === items.length - 1; }
    });
  }
  dragSrcEl.style.opacity = '1';
}
function handleDragEnd(e) { this.style.opacity = '1'; [...document.querySelectorAll('.sort-item')].forEach(el => el.style.borderColor = '#e5e7eb'); }

function setupDragDrop(containerId) {
  const list = document.getElementById(containerId);
  if (!list) return;
  [...list.querySelectorAll('.sort-item')].forEach(item => {
    item.addEventListener('dragstart', handleDragStart);
    item.addEventListener('dragenter', handleDragEnter);
    item.addEventListener('dragleave', handleDragLeave);
    item.addEventListener('dragover', handleDragOver);
    item.addEventListener('drop', handleDrop);
    item.addEventListener('dragend', handleDragEnd);
  });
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
  if (!sub) return;
  sub.style.display = 'block';
  const textarea = document.getElementById('new-info-text');
  if (!textarea) return;
  textarea.dataset.choice = value;
  // 使用 == 宽松比较，因为 onclick 传参时数字被引号包裹变成字符串
  const step = UNIFIED_TASK.steps.find(s => s.id == stepId);
  if (!step || !Array.isArray(step.options)) {
    console.error('[new-info] step or options missing', { stepId, stepIds: UNIFIED_TASK.steps.map(s=>s.id) });
    return;
  }
  const opt = step.options.find(o => o.value === value);
  textarea.placeholder = opt ? opt.subPlaceholder : '';
  document.querySelectorAll('#screen-task-unified .screening-opt').forEach(b => b.classList.remove('selected'));
  const targetBtn = document.querySelector(`#screen-task-unified .screening-opt[data-value="${value}"]`);
  if (targetBtn) targetBtn.classList.add('selected');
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
  VoiceInputManager.stopAll();
  taskBehaviorLog.unified.completed_at = new Date().toISOString();
  taskBehaviorLog.unified.answers = { ...unifiedAnswers };
  showScreen('screen-task-select');
  renderSelectableTasks();
}

// ========== 根据分流结果获取对应的自选任务集 ==========
function getSelectableTasks() {
  const map = {
    pm: PM_SELECTABLE_TASKS,
    project: PROJECT_SELECTABLE_TASKS,
    content: CONTENT_SELECTABLE_TASKS,
    ecommerce: ECOMMERCE_SELECTABLE_TASKS
  };
  const allTasks = { pm: PM_SELECTABLE_TASKS, project: PROJECT_SELECTABLE_TASKS, content: CONTENT_SELECTABLE_TASKS, ecommerce: ECOMMERCE_SELECTABLE_TASKS, uxr: UXR_SELECTABLE_TASKS, growth: GROWTH_SELECTABLE_TASKS };
  return allTasks[state.assignedTaskType] || PM_SELECTABLE_TASKS;
}

// ========== 自选任务选择页 ==========
function renderSelectableTasks() {
  const tasks = getSelectableTasks();
  taskBehaviorLog.selection_meta.select_started_at = Date.now();
  taskBehaviorLog.selection_meta.shown_tasks = tasks.map(t => t.id);

  const html = `
    <div class="fade-in">
      <p style="font-size:14px;color:#64748b;margin-bottom:20px;">选择一个你最感兴趣的方向来完成。选择会作为兴趣参考，不影响能力评估。</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;" id="selectable-tasks-grid">
        ${tasks.map((t,i) => `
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
  const tasks = getSelectableTasks();
  const now = Date.now();
  taskBehaviorLog.selection_meta.chosen = taskId;
  taskBehaviorLog.selection_meta.not_chosen = tasks.filter(t => t.id !== taskId).map(t => t.id);
  taskBehaviorLog.selection_meta.selection_duration_ms = now - taskBehaviorLog.selection_meta.select_started_at;
  taskBehaviorLog.selected.task_id = taskId;
  taskBehaviorLog.selected.started_at = new Date().toISOString();
  taskBehaviorLog.selected.steps = [];

  const task = tasks.find(t => t.id === taskId);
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
  // 切换到非文本步骤时清理语音
  VoiceInputManager.stopAll();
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
  } else if (step.type === 'multi_select') {
    html += `<div class="screening-prompt">${step.question}</div>
    <p style="font-size:13px;color:#94a3b8;margin-bottom:12px;">最多选 ${step.maxSelect} 个</p>
    <div class="screening-options" id="selected-multi-group">
      ${step.options.map(opt => `<button class="screening-opt" data-value="${opt.value}" style="text-align:left;" onclick="toggleSelectedMulti(this)">${opt.label}</button>`).join('')}
    </div>
    <button class="btn-primary" id="btn-selected-multi-confirm" disabled onclick="confirmSelectedMulti(${index},${step.maxSelect})" style="margin-top:16px;">确认选择</button>`;
  } else if (step.type === 'sort') {
    const sortSaved = window.selectedTaskAnswers[index] || step.options.map(o => o.value);
    html += `<div class="screening-prompt">${step.question}</div>
    <div id="selected-sort-list" style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px;">
      ${sortSaved.map((v,i) => {
        const opt = step.options.find(o => o.value === v);
        return `<div class="sort-item" draggable="true" data-value="${v}" style="display:flex;align-items:center;gap:10px;padding:12px 14px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;font-size:14px;cursor:grab;">
          <span style="color:#94a3b8;font-weight:600;min-width:20px;">${i+1}.</span>
          <span style="flex:1;">${opt ? opt.label : v}</span>
          <button onclick="moveSelectedSortItem('${v}',-1)" ${i===0?'disabled':''} style="padding:4px 8px;border:1px solid #e5e7eb;border-radius:6px;background:#fff;cursor:pointer;font-size:16px;">↑</button>
          <button onclick="moveSelectedSortItem('${v}',1)" ${i===sortSaved.length-1?'disabled':''} style="padding:4px 8px;border:1px solid #e5e7eb;border-radius:6px;background:#fff;cursor:pointer;font-size:16px;">↓</button>
        </div>`;
      }).join('')}
    </div>
    <button class="btn-primary" onclick="confirmSelectedSort(${index})">确认排序，下一步</button>`;
  } else if (step.type === 'resource_allocate') {
    const resUnit = step.options[0]?.unit || '';
    html += `<div class="screening-prompt">${step.question}</div>
    <p style="font-size:13px;color:#94a3b8;margin-bottom:4px;">总预算：${step.total} ${resUnit} · 拖动滑块或直接输入 · 总和必须等于 ${step.total}</p>
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
      <div style="flex:1;height:6px;background:#e5e7eb;border-radius:3px;overflow:hidden;"><div id="resource-fill-bar" style="height:100%;width:0%;background:#2563eb;border-radius:3px;transition:width .2s;"></div></div>
      <span style="font-size:13px;color:#94a3b8;white-space:nowrap;">剩余 <strong id="resource-remain">${step.total}</strong> ${resUnit}</span>
    </div>
    ${step.options.map(opt => `<div style="margin-bottom:12px;padding:14px 16px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <span style="font-size:14px;font-weight:500;">${opt.label}</span>
        <span style="font-size:13px;color:#94a3b8;"><input type="number" class="resource-input" data-value="${opt.value}" min="${opt.min}" max="${opt.max}" value="0" style="width:56px;padding:4px 6px;border:1px solid #e5e7eb;border-radius:6px;text-align:center;font-size:13px;" oninput="syncSlider(this);updateResourceSum(${step.total})"> ${opt.unit}</span>
      </div>
      <input type="range" class="resource-slider" data-value="${opt.value}" min="${opt.min}" max="${opt.max}" value="0" step="1" style="width:100%;accent-color:#2563eb;" oninput="syncInput(this);updateResourceSum(${step.total})">
    </div>`).join('')}
    <button class="btn-primary" id="btn-resource-confirm" disabled onclick="confirmResourceAlloc(${index},${step.total})">确认分配（剩余必须为 0）</button>`;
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
      <div class="classify-zone" id="classify-pool" data-cat-ids="${step.categories.map(c=>c.id).join(',')}" data-cat-labels="${step.categories.map(c=>c.label.replace(/[🔴🟡⚪]\s*/,'')).join(',')}" style="min-height:36px;display:flex;flex-wrap:wrap;gap:6px;">
        ${step.items.map((item,i) => {
          const c0 = step.categories[0]; const c1 = step.categories[1]; const c2 = step.categories[2];
          return `
          <div class="classify-pool-item" data-idx="${i}" style="display:inline-flex;align-items:center;gap:4px;padding:6px 10px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;font-size:13px;">
            <span style="margin-right:4px;">${item}</span>
            <button onclick="classifyTo('${c0.id}',${i})" style="padding:2px 6px;border:1px solid #fecaca;border-radius:4px;background:#fef2f2;color:#dc2626;cursor:pointer;font-size:11px;white-space:nowrap;">🔴 ${c0.label.replace(/[🔴🟡⚪]\s*/,'').split(' ')[0]}</button>
            <button onclick="classifyTo('${c1.id}',${i})" style="padding:2px 6px;border:1px solid #fde68a;border-radius:4px;background:#fffbeb;color:#d97706;cursor:pointer;font-size:11px;white-space:nowrap;">🟡 ${c1.label.replace(/[🔴🟡⚪]\s*/,'').split(' ')[0]}</button>
            <button onclick="classifyTo('${c2.id}',${i})" style="padding:2px 6px;border:1px solid #e5e7eb;border-radius:4px;background:#f8fafc;color:#64748b;cursor:pointer;font-size:11px;white-space:nowrap;">⚪ ${c2.label.replace(/[🔴🟡⚪]\s*/,'').split(' ')[0]}</button>
          </div>`;
        }).join('')}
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
    <textarea id="selected-step-text" data-voice-enabled="true" data-voice-field="selected-task" data-voice-max-seconds="90" data-voice-guide="你可以说：你认为问题是什么、你会先做什么、为什么这样选择。" placeholder="${step.placeholder || ''}" oninput="var l=this.value.length;var c=document.getElementById('selected-char-count');if(c)c.textContent=l;var b=document.getElementById('btn-selected-text');if(b)b.disabled=l<${step.minChars};" style="width:100%;height:120px;padding:14px;border:1px solid #e5e7eb;border-radius:10px;font-size:14px;font-family:inherit;line-height:1.7;resize:vertical;"></textarea>
    <div style="margin-top:6px;font-size:12px;color:#94a3b8;text-align:right;"><span id="selected-char-count">0</span> / ${step.minChars} 字</div>
    ${voiceStatusHTML('selected-step-text')}
    <p style="font-size:11px;color:#94a3b8;margin-top:4px;">语音仅转换为文字，不会生成或润色你的回答。请检查内容后再提交。</p>
    <button class="btn-primary" style="margin-top:12px;" id="btn-selected-text" disabled onclick="confirmSelectedText(${index},${step.minChars})">确认，完成</button>`;
  }

  html += `</div>`;

  // 渲染在 task 页面的 scenario 区域
  const scenarioEl = document.getElementById('task-scenario');
  if (scenarioEl) {
    scenarioEl.innerHTML = html;
    scenarioEl.style.display = 'block';
    setTimeout(() => setupDragDrop('selected-sort-list'), 50);
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function selectedSingleNext(stepIdx, value) {
  window.selectedTaskAnswers[stepIdx] = value;
  logBehavior('selected', { step_id: stepIdx, type:'single_select', selected: value });
  renderSelectedTaskStep(stepIdx + 1);
}

function toggleSelectedMulti(btn) {
  btn.classList.toggle('selected');
  const any = document.querySelector('#selected-multi-group .screening-opt.selected');
  document.getElementById('btn-selected-multi-confirm').disabled = !any;
}

function confirmSelectedMulti(stepIdx, maxSelect) {
  const selected = [...document.querySelectorAll('#selected-multi-group .screening-opt.selected')].map(b => b.dataset.value);
  if (selected.length > maxSelect) { alert('最多选 ' + maxSelect + ' 个'); return; }
  if (selected.length === 0) { alert('请至少选 1 个'); return; }
  window.selectedTaskAnswers[stepIdx] = selected;
  logBehavior('selected', { step_id: stepIdx, type:'multi_select', selected, selection_order: selected });
  renderSelectedTaskStep(stepIdx + 1);
}

function moveSelectedSortItem(value, direction) {
  const list = document.getElementById('selected-sort-list');
  const items = [...list.querySelectorAll('.sort-item')];
  const idx = items.findIndex(el => el.dataset.value === value);
  if (idx < 0) return;
  const newIdx = idx + direction;
  if (newIdx < 0 || newIdx >= items.length) return;
  if (direction === -1) list.insertBefore(items[idx], items[newIdx]);
  else list.insertBefore(items[newIdx], items[idx]);
  [...list.querySelectorAll('.sort-item')].forEach((el, i) => {
    el.querySelector('span').textContent = (i+1)+'.';
    const btns = el.querySelectorAll('button');
    btns[0].disabled = i === 0;
    btns[1].disabled = i === items.length - 1;
  });
}

function confirmSelectedSort(stepIdx) {
  const order = [...document.querySelectorAll('#selected-sort-list .sort-item')].map(el => el.dataset.value);
  window.selectedTaskAnswers[stepIdx] = order;
  logBehavior('selected', { step_id: stepIdx, type:'sort', order });
  renderSelectedTaskStep(stepIdx + 1);
}

function syncSlider(input) {
  const val = input.value;
  const slider = document.querySelector(`.resource-slider[data-value="${input.dataset.value}"]`);
  if (slider) slider.value = val;
}

function syncInput(slider) {
  const val = slider.value;
  const input = document.querySelector(`.resource-input[data-value="${slider.dataset.value}"]`);
  if (input) input.value = val;
}

function updateResourceSum(total) {
  const inputs = document.querySelectorAll('.resource-input');
  let sum = 0;
  inputs.forEach(inp => sum += parseInt(inp.value) || 0);
  const remain = total - sum;
  const remainEl = document.getElementById('resource-remain');
  const fillBar = document.getElementById('resource-fill-bar');
  const confirmBtn = document.getElementById('btn-resource-confirm');
  if (remainEl) remainEl.textContent = remain;
  if (fillBar) fillBar.style.width = Math.min(100, (sum / total) * 100) + '%';
  if (confirmBtn) confirmBtn.disabled = remain !== 0;
}

function confirmResourceAlloc(stepIdx, total) {
  const inputs = document.querySelectorAll('.resource-input');
  const alloc = {};
  let sum = 0;
  inputs.forEach(inp => {
    const val = parseInt(inp.value) || 0;
    alloc[inp.dataset.value] = val;
    sum += val;
  });
  if (sum !== total) {
    alert(`分配总和必须等于 ${total}，当前为 ${sum}，还差 ${total - sum}。`);
    return;
  }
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

  // 从 pool 的 data 属性读取当前任务的实际分类 ID
  const pool = document.getElementById('classify-pool');
  const catIds = (pool.dataset.catIds || 'urgent,next,later').split(',');
  const catLabels = (pool.dataset.catLabels || '紧急,下版,暂不').split(',');

  // 重建待分类项
  const div = document.createElement('div');
  div.className = 'classify-pool-item';
  div.dataset.idx = idx;
  div.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:6px 10px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;font-size:13px;';
  div.innerHTML = `<span style="margin-right:4px;">${text}</span>
    <button onclick="classifyTo('${catIds[0]}',${idx})" style="padding:2px 6px;border:1px solid #fecaca;border-radius:4px;background:#fef2f2;color:#dc2626;cursor:pointer;font-size:11px;">🔴 ${catLabels[0]}</button>
    <button onclick="classifyTo('${catIds[1]}',${idx})" style="padding:2px 6px;border:1px solid #fde68a;border-radius:4px;background:#fffbeb;color:#d97706;cursor:pointer;font-size:11px;">🟡 ${catLabels[1]}</button>
    <button onclick="classifyTo('${catIds[2]}',${idx})" style="padding:2px 6px;border:1px solid #e5e7eb;border-radius:4px;background:#f8fafc;color:#64748b;cursor:pointer;font-size:11px;">⚪ ${catLabels[2]}</button>`;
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
  if (!sub) return;
  sub.style.display = 'block';
  const textEl = document.getElementById('selected-new-info-text');
  if (!textEl) return;
  textEl.dataset.choice = value;
  const step = window.selectedTask?.steps?.[stepIdx];
  if (!step || !Array.isArray(step.options)) {
    console.error('[sel-new-info] step or options missing', { stepIdx, hasTask: !!window.selectedTask });
    return;
  }
  const opt = step.options.find(o => o.value === value);
  textEl.placeholder = opt ? opt.subPlaceholder : '';
  document.querySelectorAll('#task-scenario .screening-opt').forEach(b => b.classList.remove('selected'));
  const targetBtn = document.querySelector(`#task-scenario .screening-opt[data-value="${value}"]`);
  if (targetBtn) targetBtn.classList.add('selected');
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
  VoiceInputManager.stopAll();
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

岗位能力模型参考（精简版）：
${JSON.stringify(Object.fromEntries(Object.entries(COMPETENCY_MODELS).map(([k,v])=>[k,{role:v.role,dimensions:v.dimensions.map(d=>({name:d.name,weight:d.weight,desc:d.desc}))}])), null, 0)}`;

  // 构建用户行为摘要
  const unifiedSummary = unifiedLog.steps.map(s => {
    if (s.type === 'multi_select') return `步骤${s.step_id}[多选]: 选择了 ${s.selected.join('、')}`;
    if (s.type === 'single_select') return `步骤${s.step_id}[单选]: 选择了 ${s.selected}`;
    if (s.type === 'sort') return `步骤${s.step_id}[排序]: 排列顺序 ${s.order.join(' → ')}`;
    if (s.type === 'new_info') return `步骤${s.step_id}[新信息]: 选择"${s.choice}"`;
    if (s.type === 'text') return `步骤${s.step_id}[文字说明]: ${s.length}字`;
    return '';
  }).filter(Boolean).join('\n');

  const selectedSummary = selectedLog.steps.map(s => {
    if (s.type === 'resource_allocate') return `[资源分配]: ${JSON.stringify(s.allocation)}`;
    if (s.type === 'classify') return `[分类]: ${JSON.stringify(s.classification)}`;
    if (s.type === 'new_info') return `[新信息]: 选择"${s.choice}"`;
    if (s.type === 'single_select') return `[单选]: 选择了 ${s.selected}`;
    if (s.type === 'text') return `[文字说明]: ${s.length}字`;
    return '';
  }).filter(Boolean).join('\n');

  // 只取最终文字回答（最后一个 text 步骤的内容），精简到 120 字
  const finalTexts = [];
  const unifiedTexts = Object.entries(unifiedAnswers).filter(([k,v]) => typeof v === 'string');
  if (unifiedTexts.length) finalTexts.push(unifiedTexts[unifiedTexts.length-1][1].substring(0, 120));
  const selTexts = Object.entries(window.selectedTaskAnswers || {}).filter(([k,v]) => typeof v === 'string');
  if (selTexts.length) finalTexts.push(selTexts[selTexts.length-1][1].substring(0, 120));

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

## 用户关键回答摘要
${finalTexts.map((t,i) => `回答${i+1}: ${t}`).join('\n')}

请基于以上数据，按照岗位能力模型进行结构化分析。输出必须为严格的JSON。`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000);
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.3,
      max_tokens: 4096
    }),
    signal: controller.signal
  }).finally(() => clearTimeout(timeoutId));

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
    console.warn('JSON parse failed, attempting repair:', e.message.substring(0,80));
    let repaired = jsonStr;
    // 补全截断的 JSON：移除末尾不完整部分，补全缺失的括号
    // 1. 移除末尾的不完整字符串或字段
    repaired = repaired.replace(/,\s*"[^"]*"\s*:\s*[^\}\]]*$/, '');
    repaired = repaired.replace(/,\s*"[^"]*"\s*$/, '');
    repaired = repaired.replace(/,\s*$/, '');
    // 2. 统计并补全括号
    const stack = [];
    let inStr = false, esc = false;
    for (const ch of repaired) {
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === '{') stack.push('}');
      if (ch === '[') stack.push(']');
      if (ch === '}' || ch === ']') { if (stack.length && stack[stack.length-1] === ch) stack.pop(); }
    }
    repaired += stack.reverse().join('');
    try { return JSON.parse(repaired); }
    catch (e2) {
      const match = jsonStr.match(/\{[\s\S]*\}/);
      if (match) { try { return JSON.parse(match[0]); } catch (e3) {} }
      throw new Error('AI 返回格式异常，请重试');
    }
  }
}

async function submitAllTasks() {
  const reqId = 'analysis-' + Date.now();
  console.log('[analysis][' + reqId + '] start');
  try {
    console.log('[analysis][' + reqId + '] request sent');
    const t0 = Date.now();
    const result = await callStructuredAnalysisAPI();
    console.log('[analysis][' + reqId + '] response received in ' + (Date.now()-t0) + 'ms');
    state.analysisResult = result;
    setTimeout(() => {
      try {
        console.log('[analysis][' + reqId + '] render start');
        renderResults(result);
        showScreen('screen-results');
        console.log('[analysis][' + reqId + '] render success');
      } catch (renderErr) {
        console.error('[analysis][' + reqId + '] render error:', renderErr);
        $('#error-message').textContent = '结果渲染失败，请返回重试。';
        showScreen('screen-error');
      }
    }, 500);
  } catch (err) {
    console.error('[analysis][' + reqId + '] error:', err.name, err.message?.substring(0,100));
    const errMsg = err.name === 'AbortError' ? '分析请求超时（超过60秒），可能是回答内容较长，建议精简后重试。' : (err.message || '可能原因：网络不稳定或服务繁忙');
    $('#error-message').textContent = errMsg;
    showScreen('screen-error');
  } finally {
    console.log('[analysis][' + reqId + '] finally');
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
    const errMsg = err.name === 'AbortError' ? '分析请求超时（超过60秒），可能是回答内容较长，建议精简后重试。' : (err.message || '可能原因：网络不稳定或服务繁忙');
    $('#error-message').textContent = errMsg;
    showScreen('screen-error');
  }
}

// ========== 加载动画 ==========
let _loadingTimers = [];
function simulateLoadingSteps() {
  _loadingTimers.forEach(clearTimeout);
  _loadingTimers = [];
  const steps = ['loading-step-1', 'loading-step-2', 'loading-step-3', 'loading-step-4'];
  steps.forEach((id, i) => {
    const el = $('#' + id);
    if (!el) return;
    el.className = 'loading-step pending';
    _loadingTimers.push(setTimeout(() => {
      const prevSteps = steps.slice(0, i);
      prevSteps.forEach(s => { const e = $('#' + s); if (e) e.className = 'loading-step done'; });
      if (el) el.className = 'loading-step active';
    }, 400 + i * 550));
  });
  _loadingTimers.push(setTimeout(() => {
    steps.forEach(s => { const e = $('#' + s); if (e) e.className = 'loading-step done'; });
  }, 2600));
}
function clearLoadingTimers() {
  _loadingTimers.forEach(clearTimeout);
  _loadingTimers = [];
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

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000);
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.3,
      max_tokens: 4096
    }),
    signal: controller.signal
  }).finally(() => clearTimeout(timeoutId));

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
    console.warn('JSON parse failed, attempting repair:', e.message.substring(0,80));
    let repaired = jsonStr;
    repaired = repaired.replace(/,\s*"[^"]*"\s*:\s*[^\}\]]*$/, '');
    repaired = repaired.replace(/,\s*"[^"]*"\s*$/, '');
    repaired = repaired.replace(/,\s*$/, '');
    const stack = []; let inStr = false, esc = false;
    for (const ch of repaired) {
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === '{') stack.push('}');
      if (ch === '[') stack.push(']');
      if (ch === '}' || ch === ']') { if (stack.length && stack[stack.length-1] === ch) stack.pop(); }
    }
    repaired += stack.reverse().join('');
    try { return JSON.parse(repaired); }
    catch (e2) {
      const match = jsonStr.match(/\{[\s\S]*\}/);
      if (match) { try { return JSON.parse(match[0]); } catch (e3) {} }
      throw new Error('AI 返回格式异常，请重试');
    }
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
    const altKey = getRoleKey(alt.role);
    altHTML += `
      <div class="alt-rec">
        <div class="alt-role">📋 备选：${escapeHTML(alt.role)}</div>
        <div class="alt-reason">
          ${alt.match_reasons ? alt.match_reasons.map(r => '• ' + escapeHTML(r)).join('<br>') : ''}
          ${alt.ability_gaps && alt.ability_gaps.length > 0 ? '<br><br><strong>能力缺口：</strong>' + alt.ability_gaps.map(g => escapeHTML(g)).join('、') : ''}
          ${alt.potential_mismatch ? '<br><br><strong>注意：</strong>' + escapeHTML(alt.potential_mismatch) : ''}
          ${altKey ? '<br><br><a onclick="showJobDetail(\'' + altKey + '\')" style="font-size:13px;color:#2563eb;cursor:pointer;font-weight:500;">查看「' + escapeHTML(alt.role) + '」岗位详情 →</a>' : ''}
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

        <a onclick="showJobDetail('${getRoleKey(primary.role)}')" style="display:inline-block;margin-top:12px;font-size:14px;color:#2563eb;cursor:pointer;text-decoration:none;font-weight:500;">查看「${escapeHTML(primary.role)}」岗位详情 →</a>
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

      <div class="result-feedback" style="margin-top:20px;padding:16px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;text-align:center;box-shadow:0 1px 2px rgba(15,23,42,0.03);">
        <p style="font-size:13px;color:#94a3b8;margin-bottom:10px;">这个结果准确吗？你的反馈帮助我们改进</p>
        <div style="display:flex;justify-content:center;gap:8px;" id="feedback-buttons">
          <button class="feedback-btn" data-value="accurate" onclick="submitFeedback('accurate')" style="padding:8px 16px;border:1px solid #e5e7eb;border-radius:8px;background:#fff;color:#475569;font-size:13px;cursor:pointer;font-family:inherit;transition:all .15s;">👍 准确</button>
          <button class="feedback-btn" data-value="partial" onclick="submitFeedback('partial')" style="padding:8px 16px;border:1px solid #e5e7eb;border-radius:8px;background:#fff;color:#475569;font-size:13px;cursor:pointer;font-family:inherit;transition:all .15s;">🤔 部分准确</button>
          <button class="feedback-btn" data-value="inaccurate" onclick="submitFeedback('inaccurate')" style="padding:8px 16px;border:1px solid #e5e7eb;border-radius:8px;background:#fff;color:#475569;font-size:13px;cursor:pointer;font-family:inherit;transition:all .15s;">👎 不准确</button>
        </div>
        <div id="feedback-thanks" style="display:none;font-size:13px;color:#059669;margin-top:8px;">感谢反馈！</div>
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
    console.log('[roadmap] click, selectedRole:', state.selectedRole);
    try {
      const t0 = performance.now();
      const html = generateRoadmapClient();
      console.log('[roadmap] generation complete in', (performance.now()-t0).toFixed(0)+'ms, html len:', html.length);
      if (!html || html.length < 100) throw new Error('Generated HTML too short: ' + (html||'').length);
      $('#roadmap-content').innerHTML = html;
      console.log('[roadmap] innerHTML set');
      showScreen('screen-roadmap');
      console.log('[roadmap] screen-roadmap shown, active screens:', [...document.querySelectorAll('.screen.active')].map(s=>s.id));
      bindRoadmapEvents();
      console.log('[roadmap] events bound');
    } catch (err) {
      console.error('[roadmap] failed:', err.message, err.stack?.substring(0,200));
      $('#roadmap-content').innerHTML = '<div class="rp-page"><div class="rp-info-block" style="text-align:center;padding:40px;"><h3>路线加载失败</h3><p style="color:#64748b;">' + (err.message || '未知错误') + '</p><button class="rp-btn-primary" onclick="showScreen(\'screen-results\');window.scrollTo({top:0,behavior:\'smooth\'});">返回结果页</button></div></div>';
      showScreen('screen-roadmap');
      console.log('[roadmap] error page shown');
    }
  });
}

// ========== 学习路线生成（纯客户端模板） ==========
async function generateRoadmap() {
  // 此函数保留兼容，实际路线已改为直接客户端渲染
  try {
    const roadmapHTML = generateRoadmapClient();
    $('#roadmap-content').innerHTML = roadmapHTML;
    showScreen('screen-roadmap');
    bindRoadmapEvents();
  } catch (err) {
    console.error('[roadmap] 路线渲染失败:', err);
    $('#roadmap-content').innerHTML = '<div class="rp-page"><div class="rp-info-block" style="text-align:center;padding:40px;"><h3>路线加载失败</h3><p style="color:#64748b;">请返回上一页重新选择</p><button class="rp-btn-primary" onclick="showScreen(\'screen-results\');window.scrollTo({top:0,behavior:\'smooth\'});">返回结果页</button></div></div>';
    showScreen('screen-roadmap');
  }
}

function generateRoadmapClient() {
  const role = state.selectedRole || '';
  const hours = state.userData.hours || '5-10小时';
  const timeline = state.userData.timeline || '3-6个月';

  console.log('[roadmap] role:', role, 'hours:', hours, 'timeline:', timeline);

  // 阶段数
  let phaseCount;
  if ((timeline||'').includes('1个月内')) phaseCount = 2;
  else if ((timeline||'').includes('1-3个月')) phaseCount = 3;
  else if ((timeline||'').includes('3-6个月')) phaseCount = 3;
  else phaseCount = 4;

  const weeksTotal = phaseCount * 2;
  let roadmapTemplates = getRoadmapTemplate(role, hours, phaseCount);
  if (!roadmapTemplates || roadmapTemplates.trim().length < 50) {
    console.warn('[roadmap] template empty for role:', role, '— falling back to PM');
    roadmapTemplates = getRoadmapTemplate('产品经理', hours, phaseCount);
  }
  console.log('[roadmap] template len:', (roadmapTemplates||'').length);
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
function taskCard(week, title, desc, details, time, output, standard, skills, alt, resources) {
  return `
    <div class="rp-task-card">
      <div class="rp-task-card-header">
        <span class="rp-week-badge">${week}</span>
        <span class="rp-task-title">${escapeHTML(title)}</span>
        <span class="rp-task-time">${escapeHTML(time)}</span>
      </div>
      <p class="rp-task-desc">${escapeHTML(desc)}</p>
      ${details || resources ? `
      <button class="rp-task-details-toggle" onclick="this.nextElementSibling.classList.toggle('open');this.textContent=this.textContent.includes('查看')?'收起任务详情':'查看任务详情'">
        查看任务详情
      </button>
      <div class="rp-task-details">
        ${details ? `<p style="font-size:14px;color:#475569;line-height:1.7;">${escapeHTML(details)}</p>` : ''}
        ${resources ? `
        <div style="margin-top:${details?'16':'0'}px;padding-top:${details?'14':'0'}px;border-top:${details?'1px solid #f1f5f9':'none'};">
          <p style="font-size:12px;font-weight:600;color:#94a3b8;margin-bottom:8px;">📚 推荐学习资源</p>
          ${resources.map(r => `
            <a href="${escapeHTML(r.url)}" target="_blank" rel="noopener" style="display:block;padding:8px 10px;margin-bottom:6px;background:#f8fafc;border:1px solid #e5e7eb;border-radius:8px;text-decoration:none;transition:border-color .15s;">
              <span style="font-size:13px;color:#2563eb;font-weight:500;">${escapeHTML(r.title)}</span>
              ${r.note ? `<span style="font-size:12px;color:#94a3b8;margin-left:6px;">— ${escapeHTML(r.note)}</span>` : ''}
            </a>
          `).join('')}
        </div>` : ''}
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
function phaseBlock(num, title, meta, taskCardsHTML, extraHTML) {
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
      ${extraHTML || ''}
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
          '花 20 分钟做一个微任务：打开微信，观察"收藏"功能，写下三个问题——谁在用这个功能？他们收藏了什么？如果让你加一个功能你会加什么？不需要写长文，三个要点即可。',
          [{title:'产品经理入门：需求分析的基本方法',url:'https://www.zhihu.com/search?type=content&q=产品经理+需求分析+入门',note:'知乎搜索，选一篇高赞文章'},
           {title:'产品经理常用文档模板（PRD/BRD/竞品分析）',url:'https://www.processon.com/templates',note:'ProcessOn 模板库，搜索 PRD'}]              )}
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
          '如果觉得 PRD 太正式，先写一份 500 字的"改进提议"：你想改什么、为什么、改了之后用户会有什么变化。',
          [{title:'PRD 文档结构参考',url:'https://www.zhihu.com/search?type=content&q=PRD+需求文档+模板+结构',note:'知乎搜索，找一篇高赞的结构说明'},
           {title:'Notion PRD 模板',url:'https://www.notion.so/templates?q=prd',note:'Notion 官方模板库，搜索 PRD'}]              )}
        ${tc(4, '绘制流程草图',
          '画一个简单的页面流程或草图，让别人能理解用户如何操作。',
          '操作步骤：① 用手绘、PPT、墨刀或 Figma 免费版画出你改进后的功能流程；② 让另一个人看你的草图，观察他能否理解用户的操作路径；③ 根据反馈迭代一版。',
          '3–4 小时',
          '功能流程图或页面草图',
          '能向别人解释清楚用户的操作流程和核心交互',
          '原型设计、交互思维、沟通表达',
          '如果不会用设计工具，用笔在纸上画草图拍照，或在 PPT 里用方框和箭头拼出流程即可。',
          [{title:'Figma 免费版（网页端原型工具）',url:'https://www.figma.com/',note:'注册免费账号即可使用'},
           {title:'墨刀（中文原型工具）',url:'https://modao.cc/',note:'有免费版，中文界面友好'}]              )}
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
      `, resumeCollapsible('产品经理'))}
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
          '如果没有参与过正式项目，复盘一次小组作业或社团活动也可以——关键是有时间线和关键决策点。',
          [{title:'项目管理入门：如何做项目复盘',url:'https://www.zhihu.com/search?type=content&q=项目复盘+方法',note:'知乎搜索'},
           {title:'如何用时间线法梳理项目',url:'https://www.notion.so/templates/project-timeline',note:'Notion 项目时间线模板'}]              )}
        ${tc(2, '模拟项目计划',
          '假设要组织一场线下活动，写出完整的项目计划书。',
          '操作步骤：① 设定场景：4 周内组织一场 50 人的线下分享活动；② 写出项目目标、关键里程碑、人员分工、风险预案、沟通计划；③ 用表格或列表呈现，不需要专业模板。',
          '3–4 小时',
          '活动项目计划书',
          '包含目标、里程碑、分工、风险和沟通计划五个要素',
          '项目规划、风险预判、资源协调',
          '如果没有组织活动的场景，可以为一个假想的场景（如"帮社团办一场招新宣讲"）做计划书，重点是结构完整而非真实执行。',[{title:'Notion 项目管理模板',url:'https://www.notion.so/templates?q=project+plan',note:'免费模板'},{title:'飞书多维表格：项目甘特图',url:'https://www.feishu.cn/',note:'注册免费'}]              )}
      `)}
      ${phaseBlock(2, '工具与求职', '第 3–4 周 · 工具化呈现 + 投递准备', `
        ${tc(3, '学习基础工具并整理作品',
          '用项目管理工具重新组织前两周的产出，形成可视化作品集。',
          '操作步骤：① 了解 Trello / Notion / 飞书多维表格的基本用法（选一个即可）；② 把你第 1-2 周的复盘和计划用工具重新组织成看板或甘特图；③ 截图或导出，整理成作品集。',
          '4–5 小时',
          '工具化项目计划 + 作品集',
          '用至少一个工具呈现了项目计划，能向别人展示和讲解',
          '工具应用、可视化呈现、文档整理',
          '如果不想注册新工具，用 Excel 或飞书多维表格做一个简易甘特图，效果一样。',[{title:'Trello 看板工具（免费版）',url:'https://trello.com/',note:'注册即可使用'},{title:'Notion 中文指南',url:'https://www.notion.so/zh-cn',note:'官方中文教程'}]              )}
        ${tc(4, '修改简历并投递',
          '针对项目经理相关岗位修改简历，提炼项目经历。',
          '操作步骤：① 将项目复盘和计划书用 STAR 法则写入简历；② 在项目描述中强调"在 X 时间内协调 Y 人完成 Z 目标"；③ 列出目标公司和岗位，开始投递。',
          '4–5 小时',
          '更新后的简历 + 投递清单',
          '简历中的项目经历有明确的时间、规模和成果描述',
          '简历优化、成果量化、求职策略',
          '如果还没有投递目标，先搜 10 个项目经理岗位的 JD，提取高频关键词。')}
      `, resumeCollapsible('项目经理'))}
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
          '如果找不到 3 个同类型账号，分析 1 个账号的 15 条内容也可，重点是系统性地拆解而非数量。',
          [{title:'小红书创作学院（官方免费课程）',url:'https://www.xiaohongshu.com/creator',note:'官方内容创作指南'},
           {title:'新榜：内容运营数据工具',url:'https://www.newrank.cn/',note:'免费版可查看账号基础数据'}]              )}
        ${tc(2, '动手做内容',
          '基于分析结果，选择一个平台，自己创作并发布内容。',
          '操作步骤：① 选择小红书 / 公众号 / 知乎中的一个平台；② 基于上周的分析，自己创作并发布 2-3 条内容；③ 记录每条内容的选题思路、制作过程和发布后的数据。即使数据不好看，复盘本身就是有价值的产出。',
          '4–6 小时',
          '2-3 条已发布内容 + 内容复盘记录',
          '每条内容都有选题说明和数据追踪，并做了初步复盘',
          '内容创作、选题策划、数据追踪',
          '如果不想公开发布，在手机备忘录或 Notion 里写也可以——重点是完成"选题→制作→复盘"的完整闭环。',[{title:'Canva 免费设计工具',url:'https://www.canva.cn/',note:'中文版，拖拽式制图'},{title:'剪映：免费视频剪辑',url:'https://www.capcut.cn/',note:'官方工具，新手友好'}]              )}
      `)}
      ${phaseBlock(2, '策略与求职', '第 3–4 周 · 策略方案 + 作品集', `
        ${tc(3, '制定内容策略',
          '为一个知识类账号写一份月度内容策略方案。',
          '操作步骤：① 假设你负责一个知识类账号的内容；② 写出目标受众、内容定位、选题规划（至少 8 个选题）、发布节奏、互动策略、效果衡量指标；③ 参考你第 1 周的分析框架来支撑你的策略。',
          '4–5 小时',
          '内容策略方案（3-5 页）',
          '包含受众定位、选题规划、发布节奏和效果指标',
          '策略规划、受众分析、系统性思维',
          '如果对某些模块不确定（如发布节奏），先标记为"待验证"，写一个你觉得合理的假设即可，后续可以调整。',[{title:'内容运营策略框架参考',url:'https://www.zhihu.com/search?type=content&q=内容运营+月度规划+策略',note:'知乎搜索'},{title:'小红书创作者中心',url:'https://creator.xiaohongshu.com/',note:'官方内容策略工具'}]              )}
        ${tc(4, '作品集 + 简历',
          '整理所有产出为作品集，修改简历并开始投递。',
          '操作步骤：① 整理分析报告 + 自己做的内容 + 策略方案为一个作品集 PDF；② 用数据化语言描述你的内容分析和创作经历；③ 修改简历，列出目标公司和岗位，开始投递。',
          '4–5 小时',
          'PDF 作品集 + 更新简历',
          '作品集展示了"分析→创作→数据反馈→迭代"的完整闭环',
          '作品整理、数据化表达、求职策略',
          '如果作品集材料不够，把第 1 周的内容分析报告作为主项目即可，一份好的分析比 3 份平庸的内容更有说服力。')}
      `, resumeCollapsible('内容运营'))}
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
          '如果对品类不熟悉，从你最近买过的商品开始分析——你已经是一个真实消费者了，分析自己的决策过程就是第一步。',
          [{title:'淘宝生意参谋（免费版）',url:'https://sycm.taobao.com/',note:'官方数据工具，可查看行业趋势'},
           {title:'电商运营入门：如何做竞品分析',url:'https://www.zhihu.com/search?type=content&q=电商+竞品分析+方法',note:'知乎搜索'}]              )}
        ${tc(2, '数据拆解练习',
          '选一个店铺或商品，基于公开信息推算运营数据。',
          '操作步骤：① 选一个你感兴趣的店铺或商品；② 尝试拆解运营数据：流量从哪里来（搜索/推荐/付费）、用户进店后可能的行为路径、转化率大致水平；③ 不需要真实后台数据，根据销量、评价数、排名变化做合理估算，重点展示你的推算逻辑。',
          '3–4 小时',
          '运营数据分析练习（含假设与推算过程）',
          '数据推算有清晰的逻辑链，标注了假设和不确定性',
          '数据分析、逻辑推算、商业敏感度',
          '如果找不到合适的店铺数据，在淘宝搜索一个品类，观察搜索结果第一页的 10 个商品，用"销量排序"和"综合排序"对比差异，分析原因。',[{title:'淘宝生意参谋（官方免费版）',url:'https://sycm.taobao.com/',note:'查看行业趋势和品类数据'},{title:'电商数据指标入门',url:'https://www.zhihu.com/search?type=content&q=电商运营+核心指标+转化率',note:'知乎搜索'}]              )}
      `)}
      ${phaseBlock(2, '实践与求职', '第 3–4 周 · 优化方案 + 求职材料', `
        ${tc(3, '优化方案练习',
          '基于前两周分析，为一个商品提出具体优化建议。',
          '操作步骤：① 基于前两周的竞品分析和数据拆解，选一个商品作为优化对象；② 从标题、主图、详情页、定价四个维度逐一提出优化建议；③ 每项建议说明预期效果和验证方式。',
          '4–5 小时',
          '商品优化方案（含优化前后对比）',
          '从标题、主图、详情页、定价四个维度给出了具体优化建议',
          '运营优化、方案设计、效果预估',
          '如果不想写正式方案，做一页简单的"优化建议表"：左边列现状问题，右边列优化建议和预期效果。',[{title:'电商详情页优化指南',url:'https://www.zhihu.com/search?type=content&q=淘宝详情页+优化+转化率',note:'知乎搜索'},{title:'Canva 商品主图模板',url:'https://www.canva.cn/',note:'搜索商品主图模板'}]              )}
        ${tc(4, '作品集 + 简历',
          '整理所有产出为作品集，修改简历并开始投递。',
          '操作步骤：① 整理竞品分析表 + 数据拆解练习 + 优化方案为作品集 PDF；② 用数据化语言描述你的分析过程和优化建议，突出"基于数据分析提出优化建议，预期带来 X% 的提升"；③ 修改简历，列出目标电商公司和岗位，开始投递。',
          '5–6 小时',
          'PDF 作品集 + 更新简历 + 投递清单',
          '作品集展示了从数据到决策的完整思路，简历中有量化成果',
          '作品整理、数据化表达、求职策略',
          '如果你还没有做过完整的竞品分析，用第 1 周的竞品分析表作为核心项目写入作品集和简历即可。')}
      `, resumeCollapsible('电商运营'))}
    `
  };

  return templates[role] || '';
}
// 暴露模板键名供诊断
getRoadmapTemplate._templates = {
  '产品经理':1,'项目经理':1,'内容运营':1,'电商运营':1,'用户研究':1,'增长运营':1
};

// 开发诊断：测试所有岗位路线生成
function testAllRoadmaps() {
  const roles = ['产品经理','项目经理','内容运营','电商运营','用户研究','增长运营'];
  const saved = { role: state.selectedRole, hours: state.userData.hours, timeline: state.userData.timeline };
  state.userData.hours = state.userData.hours || '10-20小时';
  state.userData.timeline = state.userData.timeline || '3-6个月';
  const results = [];
  roles.forEach(role => {
    state.selectedRole = role;
    try {
      const html = getRoadmapTemplate(role, state.userData.hours, 2);
      const ok = html && html.length > 100 && html.includes('rp-task-card');
      results.push(`[roadmap-test] ${role}: ${ok ? 'PASS' : 'FAIL (len='+(html||'').length+')'}`);
    } catch(e) {
      results.push(`[roadmap-test] ${role}: ERROR ${e.message}`);
    }
  });
  state.selectedRole = saved.role;
  state.userData.hours = saved.hours;
  state.userData.timeline = saved.timeline;
  console.log(results.join('\n'));
  return results;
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
    '用户研究': '你的访谈方案和研究报告展示了从研究设计到洞察提炼的完整能力。在作品集中强调通过用户研究发现了关键洞察，影响了产品决策。',
    '增长运营': '你的漏斗分析和实验方案展示了数据驱动的增长思维。在作品集中强调通过漏斗分析定位了瓶颈，设计了实验方案。',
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
    '用户研究': [
      { text:'独立完成 XX 产品的用户研究方案，设计并执行 X 次深度访谈，提炼关键洞察', skills:'研究设计、访谈执行' },
      { text:'撰写 XX 产品用户体验研究报告，包含研究方法、关键发现和优先级建议', skills:'洞察提炼、报告撰写' },
      { text:'对 XX 功能进行启发式可用性评估，发现 X 个体验问题并提出改进方案', skills:'可用性评估、问题诊断' }
    ],
    '增长运营': [
      { text:'独立完成 XX App 的增长漏斗分析，定位关键流失环节，提出优化方向', skills:'增长思维、漏斗分析' },
      { text:'设计 XX 增长实验方案，包含假设、样本量估算和效果判断标准', skills:'实验设计、假设驱动' },
      { text:'完成 XX 产品的渠道分析报告，覆盖多个渠道，输出预算分配建议', skills:'渠道分析、策略制定' }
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

// ========== 简历描述生成 ==========
// 可折叠简历描述组件（嵌入任务卡片区域）
function resumeCollapsible(role) {
  const bullets = getResumeBulletData(role);
  const arr = Array.isArray(bullets) ? bullets : [];
  if (!arr.length) return '';
  const text = arr.map(b => `• ${b.text}`).join('\n');
  return `
    <details class="rp-task-card" style="margin-top:20px;cursor:default;">
      <summary style="padding:0;cursor:pointer;list-style:none;display:flex;align-items:center;gap:8px;">
        <span style="font-size:15px;font-weight:600;color:#111827;">📋 简历描述生成</span>
        <span style="font-size:13px;color:#94a3b8;">基于学习路线产出，展开后一键复制</span>
      </summary>
      <div style="margin-top:16px;padding-top:16px;border-top:1px solid #f1f5f9;">
        <p style="font-size:14px;color:#64748b;margin-bottom:12px;">完成学习任务后，用以下描述替换简历中空泛的表述。将 <strong>XX</strong> 替换为实际数据。</p>
        <div style="background:#1e293b;color:#e2e8f0;padding:16px 20px;border-radius:10px;font-size:13px;line-height:2;font-family:SF Mono,Menlo,Monaco,monospace;white-space:pre-wrap;" id="resume-text-block">${escapeHTML(text)}</div>
        <div style="margin-top:10px;display:flex;align-items:center;gap:10px;">
          <button class="rp-btn-sm" onclick="copyResumeText()" style="background:#2563eb;color:#fff;border-color:#2563eb;">📋 一键复制</button>
          <span id="copy-feedback" style="font-size:12px;color:#059669;display:none;">已复制</span>
        </div>
      </div>
    </details>`;
}

function getResumeBulletData(role) {
  const bullets = {
    '产品经理': [
      { text:'独立完成 XX App 的 XX 功能分析，基于用户场景和问题诊断，输出改进方案和优先级评估', skills:'需求分析、产品判断' },
      { text:'对 X 名用户进行行为观察和访谈，发现 X 个关键体验问题，形成用户洞察报告', skills:'用户研究、观察分析' },
      { text:'撰写 XX 功能的简易需求文档，包含用户场景、问题定义、解决思路和成功标准', skills:'文档撰写、逻辑表达' },
      { text:'绘制功能流程图和页面草图，通过用户反馈验证交互方案可行性', skills:'原型设计、沟通表达' }
    ],
    '项目经理': [
      { text:'独立复盘 XX 项目全过程，梳理关键节点、分工和风险，输出项目复盘报告', skills:'复盘分析、流程梳理' },
      { text:'策划并模拟执行一场 XX 活动的完整项目计划，包含里程碑、WBS 分解和风险预案', skills:'项目规划、风险预判' },
      { text:'使用 Notion/飞书搭建项目看板和甘特图，实现任务可视化和进度跟踪', skills:'工具应用、可视化呈现' }
    ],
    '内容运营': [
      { text:'系统分析 X 个 XX 领域账号的内容策略，拆解 X 条内容样本，提炼选题框架和差异化定位', skills:'内容分析、策略归纳' },
      { text:'独立运营 XX 平台账号 X 天，发布 X 条内容，通过数据复盘将互动率提升 X%', skills:'内容创作、数据追踪' },
      { text:'制定月度内容策略方案，包含受众定位、选题规划、发布节奏和效果指标', skills:'策略规划、系统性思维' }
    ],
    '用户研究': [
      { text:'独立完成 XX 产品的用户研究方案，设计并执行 X 次深度访谈，提炼关键洞察', skills:'研究设计、访谈执行' },
      { text:'撰写 XX 产品用户体验研究报告，包含研究方法、关键发现和优先级建议', skills:'洞察提炼、报告撰写' },
      { text:'对 XX 功能进行启发式可用性评估，发现 X 个体验问题并提出改进方案', skills:'可用性评估、问题诊断' }
    ],
    '增长运营': [
      { text:'独立完成 XX App 的增长漏斗分析，定位关键流失环节，提出优化方向', skills:'增长思维、漏斗分析' },
      { text:'设计 XX 增长实验方案，包含假设、样本量估算和效果判断标准', skills:'实验设计、假设驱动' },
      { text:'完成 XX 产品的渠道分析报告，覆盖多个渠道，输出预算分配建议', skills:'渠道分析、策略制定' }
    ],
    '电商运营': [
      { text:'完成 XX 品类 X 款商品的竞品对比分析，从标题、主图、详情页、定价四维度输出优化方案', skills:'竞品分析、商业判断' },
      { text:'基于公开数据拆解 XX 店铺的运营漏斗，推算流量来源和转化瓶颈，形成数据诊断报告', skills:'数据分析、逻辑推算' },
      { text:'针对 XX 商品提出具体优化建议，覆盖主图/标题/详情页/定价，预估转化提升 X%', skills:'运营优化、方案设计' }
    ]
  };

  return bullets[role] || [];
}

function copyResumeText() {
  const el = document.getElementById('resume-text-block');
  if (!el) return;
  navigator.clipboard.writeText(el.textContent).then(() => {
    const fb = document.getElementById('copy-feedback');
    if (fb) { fb.style.display = 'inline'; setTimeout(() => { fb.style.display = 'none'; }, 2000); }
  }).catch(() => {
    // fallback
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    alert('请按 Cmd+C 复制');
  });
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

// ========== 结果反馈 ==========
function submitFeedback(value) {
  const labels = { accurate:'准确', partial:'部分准确', inaccurate:'不准确' };
  // 记录反馈
  taskBehaviorLog.feedback = { value, label: labels[value], timestamp: Date.now() };
  // UI 反馈
  document.querySelectorAll('.feedback-btn').forEach(b => {
    b.disabled = true;
    b.style.opacity = b.dataset.value === value ? '1' : '0.4';
    if (b.dataset.value === value) {
      b.style.borderColor = '#2563eb';
      b.style.background = '#eff6ff';
      b.style.color = '#2563eb';
    }
  });
  document.getElementById('feedback-thanks').style.display = 'block';
}

// ========== 岗位详情页 ==========
function showJobDetail(roleKey) {
  const job = JOB_DATABASE[roleKey];
  if (!job) return;

  const html = `
    <div class="job-detail-page fade-in">
      <span class="job-detail-back" onclick="showScreen('screen-results');window.scrollTo({top:0,behavior:'smooth'});">← 返回结果</span>
      <div class="job-detail-hero">
        <div class="job-detail-category">${escapeHTML(job.category)}</div>
        <h1 class="job-detail-name">${escapeHTML(job.name)}</h1>
        <p class="job-detail-overview">${escapeHTML(job.overview)}</p>
      </div>

      <div class="job-detail-grid">
        <div class="job-detail-card">
          <h4>日常工作</h4>
          <ul>${job.daily.map(d => `<li>${escapeHTML(d)}</li>`).join('')}</ul>
        </div>
        <div class="job-detail-card">
          <h4>核心能力</h4>
          <ul>${job.competencies.map(c => `<li>${escapeHTML(c)}</li>`).join('')}</ul>
        </div>
        <div class="job-detail-card">
          <h4>入门技能</h4>
          <ul>${job.entrySkills.map(s => `<li>${escapeHTML(s)}</li>`).join('')}</ul>
        </div>
        <div class="job-detail-card">
          <h4>常用工具</h4>
          <div class="job-detail-tags">${job.tools.map(t => `<span class="job-detail-tag">${escapeHTML(t)}</span>`).join('')}</div>
        </div>
        <div class="job-detail-card full">
          <h4>职业发展路径</h4>
          <p style="font-size:14px;color:#475569;line-height:1.7;">${escapeHTML(job.careerPath[0])}</p>
        </div>
        <div class="job-detail-card">
          <h4>适合背景</h4>
          <p style="font-size:14px;color:#475569;line-height:1.7;">${escapeHTML(job.suitableBg)}</p>
        </div>
        <div class="job-detail-card">
          <h4>可能不适合</h4>
          <ul>${job.unsuitable.map(u => `<li>${escapeHTML(u)}</li>`).join('')}</ul>
        </div>
      </div>

      <div class="job-detail-card full" style="margin-bottom:20px;">
        <h4>薪资参考</h4>
        <p style="font-size:12px;color:#94a3b8;margin-bottom:12px;">${escapeHTML(job.salaryNote)}</p>
        <div class="job-detail-salary">
          <div class="job-detail-salary-item">
            <div class="level">初级（0-2年）</div>
            <div class="range">${escapeHTML(job.salary.junior)}</div>
          </div>
          <div class="job-detail-salary-item">
            <div class="level">中级（2-5年）</div>
            <div class="range">${escapeHTML(job.salary.mid)}</div>
          </div>
          <div class="job-detail-salary-item">
            <div class="level">高级（5年+）</div>
            <div class="range">${escapeHTML(job.salary.senior)}</div>
          </div>
        </div>
      </div>

      <p class="job-detail-source">${escapeHTML(job.source)} · 更新于 ${escapeHTML(job.updated)}</p>

      <div class="job-detail-actions">
        <button class="rp-btn-primary" onclick="showScreen('screen-roadmap');window.scrollTo({top:0,behavior:'smooth'});">查看学习路线</button>
        <button class="rp-btn-secondary" onclick="showScreen('screen-results');window.scrollTo({top:0,behavior:'smooth'});">返回匹配结果</button>
      </div>
    </div>`;

  document.getElementById('job-detail-content').innerHTML = html;
  showScreen('screen-job-detail');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ================================================================
//  浏览器语音识别模块（Web Speech API）— 重写版
//  分离 sessionActive / recognizerRunning / manuallyStopped
// ================================================================
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

const VoiceRecognizer = {
  // --- 状态变量 ---
  recognition: null,
  sessionActive: false,       // 用户是否处于一次语音回答中
  recognizerRunning: false,   // SpeechRecognition 实例是否在运行
  manuallyStopped: false,     // 用户点击了结束
  cancelled: false,           // 用户点击了取消
  hasFinalized: false,        // 防止 finalizeVoiceSession 重复执行
  finalTranscript: '',
  interimTranscript: '',
  latestInterimTranscript: '',
  startTime: 0,
  timerInterval: null,
  autoStopTimeout: null,
  finalizeTimer: null,        // 兜底超时
  restartTimer: null,         // 自动重启定时器
  restartCount: 0,
  maxRestarts: 5,
  maxSeconds: 90,
  targetTextareaId: null,
  statusElId: null,
  _pendingTranscript: '',

  isSupported() { return !!SpeechRecognition; },

  // ========== 开始 ==========
  start(targetTextareaId, statusElId) {
    if (this.sessionActive) return;
    this._resetAll();
    this.sessionActive = true;
    this.cancelled = false;
    this.targetTextareaId = targetTextareaId;
    this.statusElId = statusElId;
    this.startTime = Date.now();
    this._ensurePreview();

    this._startRecognition();
    this._showUI('listening');
    this.timerInterval = setInterval(() => this._updateTimerUI(), 200);
    this.autoStopTimeout = setTimeout(() => {
      if (this.sessionActive) { this._showUI('finalizing'); this.stop(); }
    }, this.maxSeconds * 1000);
  },

  _startRecognition() {
    try {
      this.recognition = new SpeechRecognition();
      this.recognition.lang = 'zh-CN';
      this.recognition.interimResults = true;
      this.recognition.continuous = true;
      this.recognition.maxAlternatives = 1;

      this.recognition.onresult = (e) => {
        let newFinal = '', newInterim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) newFinal += t; else newInterim += t;
        }
        if (newFinal) this.finalTranscript = this._mergeDedup(this.finalTranscript, newFinal);
        this.interimTranscript = newInterim;
        this.latestInterimTranscript = newInterim;
        this._updatePreview();
      };

      this.recognition.onerror = (e) => {
        if (e.error === 'aborted') return;
        this._handleError(e.error);
      };

      this.recognition.onend = () => {
        this.recognizerRunning = false;
        if (!this.sessionActive || this.cancelled) return;
        if (this.manuallyStopped) { this._finalizeVoiceSession(); return; }
        // 停顿导致 onend → 自动重启
        if (this.restartCount < this.maxRestarts) {
          this.restartCount++;
          this._showUI('reconnecting');
          this.restartTimer = setTimeout(() => {
            if (this.sessionActive && !this.manuallyStopped && !this.cancelled) {
              this._startRecognition();
            }
          }, 350);
        } else {
          this._finalizeVoiceSession();
        }
      };

      this.recognition.start();
      this.recognizerRunning = true;
    } catch (_) {
      this.recognizerRunning = false;
      if (this.sessionActive && !this.manuallyStopped) {
        this.restartTimer = setTimeout(() => { if (this.sessionActive && !this.manuallyStopped) this._startRecognition(); }, 400);
      }
    }
  },

  // ========== 结束 ==========
  stop() {
    if (!this.sessionActive || this.manuallyStopped) return;
    this.manuallyStopped = true;
    // 立即反馈
    this._showUI('finalizing');
    this._clearTimers();
    // 停止识别器
    try { if (this.recognizerRunning) this.recognition.stop(); } catch (_) {}
    this.recognizerRunning = false;
    // 兜底：最多等 2 秒
    this.finalizeTimer = setTimeout(() => this._finalizeVoiceSession(), 2000);
    // 如果已经有一些结果且识别器未运行，直接完成
    if (!this.recognizerRunning) {
      clearTimeout(this.finalizeTimer);
      setTimeout(() => this._finalizeVoiceSession(), 400);
    }
  },

  // ========== 取消 ==========
  cancel() {
    this.cancelled = true;
    this.sessionActive = false;
    this._clearTimers();
    try { this.recognition.abort(); } catch (_) {}
    this.recognizerRunning = false;
    this.recognition = null;
    this._removePreview();
    this._renderIdle();
  },

  // ========== 防重复的最终处理 ==========
  _finalizeVoiceSession() {
    if (this.hasFinalized) return;
    this.hasFinalized = true;
    this.sessionActive = false;
    this.recognizerRunning = false;
    this._clearTimers();
    try { if (this.recognition) { this.recognition.abort(); } } catch (_) {}
    this.recognition = null;

    // 用 finalTranscript，必要时合并 latestInterim
    let text = this.finalTranscript.trim();
    if (!text && this.latestInterimTranscript) text = this.latestInterimTranscript.trim();
    if (!text) {
      this._showUI('error', '未识别到语音内容，请重试或使用文字输入。');
      setTimeout(() => { this._removePreview(); this._renderIdle(); }, 2500);
      return;
    }
    this._writeToTextarea(text);
  },

  // ========== 文本框写入（持久选择面板） ==========
  _writeToTextarea(text) {
    const ta = document.getElementById(this.targetTextareaId);
    if (!ta) return;
    const existing = ta.value.trim();
    if (!existing) {
      ta.value = text;
      ta.dispatchEvent(new Event('input'));
      this._showUI('done', '已转换为文字，请检查后再提交。');
      state.voiceMeta = { inputMethod:'voice', voiceDuration:Math.floor((Date.now()-this.startTime)/1000), originalTranscript:text, transcriptEdited:false };
      this._removePreview();
      setTimeout(() => this._renderIdle(), 3000);
    } else {
      // 持久选择面板——不会自动消失
      this._showMergeDialog(text);
    }
  },

  _showMergeDialog(text) {
    this._pendingTranscript = text;
    const el = document.getElementById(this.statusElId);
    if (!el) return;
    const shortPreview = text.length > 80 ? text.substring(0, 80) + '…' : text;
    el.innerHTML = `<div class="voice-merge-panel" id="voice-merge-panel">
      <p style="font-size:14px;font-weight:600;color:#111827;margin-bottom:4px;">文本框已有内容，如何处理？</p>
      <div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:8px;padding:10px 12px;margin-bottom:12px;font-size:13px;color:#475569;max-height:80px;overflow-y:auto;">${shortPreview}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="rp-btn-sm" id="merge-replace-btn" onclick="VoiceRecognizer._doReplace()" style="background:#2563eb;color:#fff;border-color:#2563eb;">替换原内容</button>
        <button type="button" class="rp-btn-sm" id="merge-append-btn" onclick="VoiceRecognizer._doAppend()">追加到末尾</button>
        <button type="button" class="rp-btn-sm" id="merge-cancel-btn" onclick="VoiceRecognizer._doCancelMerge()">取消</button>
      </div>
    </div>`;
    // 监听 Esc 键
    const escHandler = (e) => { if (e.key === 'Escape') { this._doCancelMerge(); document.removeEventListener('keydown', escHandler); } };
    document.addEventListener('keydown', escHandler);
    this._escHandler = escHandler;
  },

  _doReplace() {
    this._cleanupMerge();
    const ta = document.getElementById(this.targetTextareaId);
    if (ta) { ta.value = this._pendingTranscript; ta.dispatchEvent(new Event('input')); }
    this._showUI('done', '已替换为识别内容，请检查后提交。');
    state.voiceMeta = { inputMethod:'voice', voiceDuration:Math.floor((Date.now()-this.startTime)/1000), originalTranscript:this._pendingTranscript, transcriptEdited:false };
    this._pendingTranscript = '';
    this._removePreview();
    setTimeout(() => this._renderIdle(), 3000);
  },

  _doAppend() {
    this._cleanupMerge();
    const ta = document.getElementById(this.targetTextareaId);
    if (ta) { ta.value = ta.value + '\n\n' + this._pendingTranscript; ta.dispatchEvent(new Event('input')); }
    this._showUI('done', '已追加到末尾，请检查后提交。');
    if (state.voiceMeta) state.voiceMeta.transcriptEdited = true;
    this._pendingTranscript = '';
    this._removePreview();
    setTimeout(() => this._renderIdle(), 3000);
  },

  _doCancelMerge() {
    this._cleanupMerge();
    this._pendingTranscript = '';
    this._removePreview();
    this._renderIdle();
  },

  _cleanupMerge() {
    if (this._escHandler) { document.removeEventListener('keydown', this._escHandler); this._escHandler = null; }
  },

  // ========== 实时预览 ==========
  _ensurePreview() {
    if (document.getElementById('voice-live-preview')) return;
    const ta = document.getElementById(this.targetTextareaId);
    if (!ta) return;
    const preview = document.createElement('div');
    preview.id = 'voice-live-preview';
    preview.className = 'voice-live-preview';
    preview.setAttribute('aria-live', 'polite');
    preview.innerHTML = `<div class="voice-live-preview-header"><span>本次回答预览</span><span class="voice-live-status">正在识别</span></div><div class="voice-live-text"><span class="voice-final-text"></span><span class="voice-interim-text"></span></div>`;
    ta.parentNode.insertBefore(preview, ta.nextSibling);
  },

  _updatePreview() {
    const finalEl = document.querySelector('#voice-live-preview .voice-final-text');
    const interimEl = document.querySelector('#voice-live-preview .voice-interim-text');
    const statusEl = document.querySelector('#voice-live-preview .voice-live-status');
    if (finalEl) finalEl.textContent = this.finalTranscript;
    if (interimEl) interimEl.textContent = this.interimTranscript;
    if (statusEl) {
      if (this.manuallyStopped) statusEl.textContent = '正在整理';
      else if (!this.recognizerRunning && this.sessionActive) statusEl.textContent = '继续聆听中';
      else statusEl.textContent = '正在识别';
    }
    // 自动滚动预览区到底部
    const textDiv = document.querySelector('#voice-live-preview .voice-live-text');
    if (textDiv) textDiv.scrollTop = textDiv.scrollHeight;
  },

  _removePreview() {
    const el = document.getElementById('voice-live-preview');
    if (el) el.remove();
  },

  // ========== UI ==========
  _showUI(state, message) {
    const el = document.getElementById(this.statusElId);
    if (!el) return;

    const time = this._formatTime();
    const snippet = this.finalTranscript.length > 60 ? this.finalTranscript.substring(this.finalTranscript.length - 60) : this.finalTranscript;

    if (state === 'listening') {
      el.innerHTML = `<div class="voice-status voice-status--recording">
        <span>正在听你说 ${time} / 01:30</span>
        <button type="button" class="rp-btn-sm" onclick="VoiceRecognizer.stop()" style="margin-left:8px;">结束回答</button>
        <button type="button" class="rp-btn-sm" onclick="VoiceRecognizer.cancel()">取消</button>
      </div>`;
    } else if (state === 'reconnecting') {
      el.innerHTML = `<div class="voice-status voice-status--recording">
        <span>正在继续聆听…… ${time} / 01:30</span>
        <button type="button" class="rp-btn-sm" onclick="VoiceRecognizer.stop()" style="margin-left:8px;">结束回答</button>
        <button type="button" class="rp-btn-sm" onclick="VoiceRecognizer.cancel()">取消</button>
      </div>`;
    } else if (state === 'finalizing') {
      el.innerHTML = `<div class="voice-status voice-status--transcribing">
        <span>正在整理最后一段语音……</span>
      </div>`;
    } else {
      el.innerHTML = `<div class="voice-status voice-status--${state}">${message || ''}</div>`;
    }
    this._updatePreview();
  },

  _updateTimerUI() {
    if (!this.sessionActive || this.manuallyStopped) return;
    this._showUI(this.recognizerRunning ? 'listening' : 'reconnecting');
  },

  // ========== 错误处理 ==========
  _handleError(error) {
    if (error === 'aborted') return;
    const msgs = {
      'not-allowed':'未获得麦克风权限，请在浏览器设置中允许访问，或继续使用文字输入。',
      'audio-capture':'没有检测到可用麦克风，请检查设备或使用文字输入。',
      'no-speech':'暂时没有识别到语音，请重新尝试或使用文字输入。',
      'network':'语音识别服务连接失败，请检查网络或使用文字输入。',
      'language-not-supported':'当前浏览器不支持中文语音识别，请使用文字输入。'
    };
    const msg = msgs[error] || '语音识别暂时不可用，请重新尝试或使用文字输入。';
    this.sessionActive = false;
    this.recognizerRunning = false;
    this._clearTimers();
    this._showUI('error', msg);
    this._removePreview();
    setTimeout(() => this._renderIdle(), 3000);
  },

  // ========== 工具函数 ==========
  _formatTime() {
    const e = Math.floor((Date.now() - this.startTime) / 1000);
    return String(Math.floor(e/60)).padStart(2,'0') + ':' + String(e%60).padStart(2,'0');
  },

  _mergeDedup(existing, addition) {
    // 简单去重：如果 addition 的开头与 existing 的结尾重叠，去除重叠部分
    if (!existing) return addition;
    const minOverlap = 3;
    for (let i = Math.min(existing.length, addition.length); i >= minOverlap; i--) {
      if (existing.endsWith(addition.substring(0, i))) {
        return existing + addition.substring(i);
      }
    }
    return existing + addition;
  },

  _clearTimers() {
    clearInterval(this.timerInterval);
    clearTimeout(this.autoStopTimeout);
    clearTimeout(this.finalizeTimer);
    clearTimeout(this.restartTimer);
    this.restartCount = 0;
  },

  _verifyDOM() {
    // 检查目标 textarea 和状态区是否仍在 DOM 中
    if (!this.targetTextareaId) return false;
    const ta = document.getElementById(this.targetTextareaId);
    if (!ta) return false;
    return true;
  },

  _safeWrite(text) {
    if (!this._verifyDOM()) {
      this.destroy(true);
      return false;
    }
    this._writeToTextarea(text);
    return true;
  },

  // 销毁：停止一切并清理引用，可选静默
  destroy(silent) {
    if (this.sessionActive) {
      this.cancelled = true;
      this.sessionActive = false;
    }
    this._clearTimers();
    try { if (this.recognition) this.recognition.abort(); } catch (_) {}
    this.recognizerRunning = false;
    this.recognition = null;
    this._removePreview();
    this._cleanupMerge();
    if (!silent) {
      const el = document.getElementById(this.statusElId);
      if (el) el.innerHTML = voiceStatusHTML(this.targetTextareaId);
    }
    this._resetAll();
    // 清除全局活跃引用
    if (VoiceInputManager.activeController === this) {
      VoiceInputManager.activeController = null;
    }
  },

  _resetAll() {
    this._clearTimers();
    this.recognition = null;
    this.sessionActive = false;
    this.recognizerRunning = false;
    this.manuallyStopped = false;
    this.cancelled = false;
    this.hasFinalized = false;
    this.finalTranscript = '';
    this.interimTranscript = '';
    this.latestInterimTranscript = '';
    this.restartCount = 0;
    this._pendingTranscript = '';
    this._cleanupMerge();
  },

  _renderIdle() {
    this._resetAll();
    if (!this._verifyDOM()) return;
    const el = document.getElementById(this.statusElId);
    if (!el) return;
    el.innerHTML = voiceStatusHTML(this.targetTextareaId);
  }
};

// ========== 统一语音管理器 ==========
const VoiceInputManager = {
  activeController: null,

  activate(controller) {
    if (this.activeController && this.activeController !== controller) {
      this.activeController.destroy(true);
    }
    this.activeController = controller;
  },

  stopAll() {
    if (this.activeController) {
      this.activeController.destroy(true);
      this.activeController = null;
    }
  }
};

// 初始化语音字段（找 data-voice-enabled 的 textarea，生成语音面板）
function initVoiceFields(root) {
  root = root || document;
  const textareas = root.querySelectorAll('textarea[data-voice-enabled]');
  textareas.forEach(ta => {
    if (ta.dataset.voiceInitialized === 'true') return;
    ta.dataset.voiceInitialized = 'true';

    const fieldName = ta.dataset.voiceField || ta.id;
    const sid = 'voice-status-' + ta.id;
    const maxSec = parseInt(ta.dataset.voiceMaxSeconds) || 90;
    const guide = ta.dataset.voiceGuide || '';

    // 检查是否已有语音面板
    if (document.getElementById(sid)) return;

    const panel = document.createElement('div');
    panel.className = 'voice-input-panel';
    panel.id = sid;
    panel.innerHTML = voiceStatusHTMLInner(ta.id, sid, maxSec, guide);
    ta.parentNode.insertBefore(panel, ta.nextSibling);

    // 语音提示行
    const hint = document.createElement('p');
    hint.style.cssText = 'font-size:11px;color:#94a3b8;margin-top:4px;';
    hint.textContent = '语音仅转换为文字，不会生成或润色你的回答，请检查后再提交。';
    panel.parentNode.insertBefore(hint, panel.nextSibling);
  });
}

function voiceStatusHTMLInner(textareaId, statusElId, maxSec, guide) {
  if (!VoiceRecognizer.isSupported()) {
    return '<div class="voice-status voice-status--error"><span>当前浏览器暂不支持语音识别，请使用文字输入。</span></div>';
  }
  const guideHTML = guide ? `<span style="font-size:12px;color:#94a3b8;">${guide}</span>` : '<span style="font-size:12px;color:#94a3b8;">不想打字？可以直接说，系统只将语音转为文字。</span>';
  return `
    <button type="button" class="voice-record-button" onclick="VoiceInputManager.stopAll();VoiceRecognizer.start('${textareaId}','${statusElId}');VoiceInputManager.activate(VoiceRecognizer);">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="1" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="17" x2="12" y2="23"/></svg>
      <span>语音回答</span>
    </button>
    ${guideHTML}`;
}

// 语音状态栏 HTML（初始状态）
function voiceStatusHTML(textareaId) {
  const sid = 'voice-status-' + textareaId;
  if (!VoiceRecognizer.isSupported()) {
    return '<div class="voice-status voice-status--error" id="' + sid + '"><span>当前浏览器暂不支持语音识别，请使用文字输入。</span><p style="font-size:11px;color:#94a3b8;margin:4px 0 0;">语音识别由浏览器提供，具体处理方式取决于浏览器和设备。你也可以随时改用文字输入。</p></div>';
  }
  // 使用与 initVoiceFields 一致的模板
  return voiceStatusHTMLInner(textareaId, sid, 90, '你可以依次说：你认为问题是什么、你会先做什么、为什么这样选择。');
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
    '产品经理': 'pm', '项目经理': 'project', '内容运营': 'content', '电商运营': 'ecommerce',
    '用户研究': 'uxr', '增长运营': 'growth'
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
