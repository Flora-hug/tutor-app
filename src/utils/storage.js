// localStorage 数据层封装：题库读写 + 首次初始化种子库

const STORAGE_KEY = 'my_questions_v2' // v2: 题库扩充至 60 题（初中数学/物理/小学数学）

// 初始种子题库（本地无数据时写入）
// chapter 前缀标明科目，方便搜索和列表区分：初中数学 / 初中物理 / 小学数学
const SEED_QUESTIONS = [
  // ===== 初中数学 =====
  { id: 1, chapter: '初中数学·二次函数', text: 'y=x²+2x+1的顶点坐标是？', answer: '(-1,0)' },
  { id: 2, chapter: '初中数学·二次函数', text: '抛物线y=2x²-4x+3的对称轴是？', answer: 'x=1' },
  { id: 3, chapter: '初中数学·二次函数', text: '抛物线y=x²-4与x轴的交点坐标是？', answer: '(-2,0)和(2,0)' },
  { id: 4, chapter: '初中数学·一次函数', text: 'y=3x+2与x轴的交点坐标？', answer: '(-2/3,0)' },
  { id: 5, chapter: '初中数学·一次函数', text: '一次函数y=2x-6，当y=0时x等于多少？', answer: 'x=3' },
  { id: 6, chapter: '初中数学·方程', text: '解一元一次方程：2x+3=7', answer: 'x=2' },
  { id: 7, chapter: '初中数学·方程', text: '解一元二次方程：x²-5x+6=0', answer: 'x=2或x=3' },
  { id: 8, chapter: '初中数学·不等式', text: '解不等式：2x-1>3', answer: 'x>2' },
  { id: 9, chapter: '初中数学·因式分解', text: '因式分解：x²-9', answer: '(x+3)(x-3)' },
  { id: 10, chapter: '初中数学·整式', text: '计算：(a+b)²展开等于？', answer: 'a²+2ab+b²' },
  { id: 11, chapter: '初中数学·勾股定理', text: '直角三角形两直角边为3和4，斜边长是？', answer: '5' },
  { id: 12, chapter: '初中数学·几何', text: '三角形内角和是多少度？', answer: '180°' },
  { id: 13, chapter: '初中数学·几何', text: '正n边形的内角和公式是？', answer: '(n-2)×180°' },
  { id: 14, chapter: '初中数学·圆', text: '半径为r的圆，面积公式是？', answer: 'πr²' },
  { id: 15, chapter: '初中数学·圆', text: '同弧所对的圆周角是圆心角的多少？', answer: '一半' },
  { id: 16, chapter: '初中数学·三角函数', text: 'sin30°的值是？', answer: '1/2' },
  { id: 17, chapter: '初中数学·三角函数', text: 'cos60°等于多少？', answer: '1/2' },
  { id: 18, chapter: '初中数学·三角函数', text: 'tan45°等于多少？', answer: '1' },
  { id: 19, chapter: '初中数学·概率', text: '掷一枚均匀硬币，正面朝上的概率是？', answer: '1/2' },
  { id: 20, chapter: '初中数学·统计', text: '一组数据2,4,6,8的平均数是？', answer: '5' },
  // ===== 初中物理 =====
  { id: 21, chapter: '初中物理·运动', text: '测量物体运动的平均速度，公式是？', answer: 'v=s/t（路程除以时间）' },
  { id: 22, chapter: '初中物理·运动', text: '一辆车3小时行驶180千米，平均速度是？', answer: '60千米/小时' },
  { id: 23, chapter: '初中物理·运动', text: '速度的国际单位是？', answer: '米每秒（m/s）' },
  { id: 24, chapter: '初中物理·测量', text: '刻度尺测量长度时，视线应该怎样？', answer: '正对刻度线，与尺面垂直' },
  { id: 25, chapter: '初中物理·力', text: '重力的计算公式是？', answer: 'G=mg（g≈9.8N/kg）' },
  { id: 26, chapter: '初中物理·力', text: '质量为2kg的物体所受重力约是？（g取10）', answer: '20N' },
  { id: 27, chapter: '初中物理·密度', text: '密度的计算公式是？', answer: 'ρ=m/V（质量除以体积）' },
  { id: 28, chapter: '初中物理·密度', text: '水的密度是多少？', answer: '1.0×10³ kg/m³' },
  { id: 29, chapter: '初中物理·压强', text: '压强的计算公式是？', answer: 'p=F/S（压力除以受力面积）' },
  { id: 30, chapter: '初中物理·浮力', text: '阿基米德原理：浮力等于什么？', answer: '物体排开液体所受的重力' },
  { id: 31, chapter: '初中物理·电学', text: '欧姆定律的公式是？', answer: 'I=U/R（电流=电压/电阻）' },
  { id: 32, chapter: '初中物理·电学', text: '电阻的单位是？', answer: '欧姆（Ω）' },
  { id: 33, chapter: '初中物理·电学', text: '电功率的计算公式是？', answer: 'P=UI（电压乘以电流）' },
  { id: 34, chapter: '初中物理·电学', text: '串联电路中各处的电流有什么关系？', answer: '处处相等' },
  { id: 35, chapter: '初中物理·光学', text: '光在真空中的传播速度约是？', answer: '3×10⁸ m/s' },
  { id: 36, chapter: '初中物理·光学', text: '平面镜成像的特点是？', answer: '等大、正立的虚像，像与物到镜面距离相等' },
  { id: 37, chapter: '初中物理·声学', text: '声音的传播需要什么？', answer: '需要介质，真空不能传声' },
  { id: 38, chapter: '初中物理·功', text: '功的计算公式是？', answer: 'W=Fs（力乘以在力方向上移动的距离）' },
  { id: 39, chapter: '初中物理·杠杆', text: '杠杆的平衡条件是？', answer: 'F₁L₁=F₂L₂（动力×动力臂=阻力×阻力臂）' },
  { id: 40, chapter: '初中物理·热学', text: '水的比热容是多少？', answer: '4.2×10³ J/(kg·℃)' },
  // ===== 小学数学 =====
  { id: 41, chapter: '小学数学·四则运算', text: '计算：25×4=？', answer: '100' },
  { id: 42, chapter: '小学数学·四则运算', text: '计算：125×8=？', answer: '1000' },
  { id: 43, chapter: '小学数学·简便运算', text: '简便计算：99×48+48=？', answer: '4800' },
  { id: 44, chapter: '小学数学·分数', text: '计算：1/2 + 1/3 = ？', answer: '5/6' },
  { id: 45, chapter: '小学数学·分数', text: '计算：3/4 × 2/3 = ？', answer: '1/2' },
  { id: 46, chapter: '小学数学·小数', text: '计算：0.25 + 0.75 = ？', answer: '1' },
  { id: 47, chapter: '小学数学·百分数', text: '80的25%是多少？', answer: '20' },
  { id: 48, chapter: '小学数学·面积', text: '长5厘米、宽3厘米的长方形面积是？', answer: '15平方厘米' },
  { id: 49, chapter: '小学数学·面积', text: '边长4厘米的正方形面积是？', answer: '16平方厘米' },
  { id: 50, chapter: '小学数学·周长', text: '长6、宽4的长方形周长是？', answer: '20' },
  { id: 51, chapter: '小学数学·圆', text: '半径2厘米的圆面积是？（π取3.14）', answer: '12.56平方厘米' },
  { id: 52, chapter: '小学数学·体积', text: '棱长3厘米的正方体体积是？', answer: '27立方厘米' },
  { id: 53, chapter: '小学数学·单位换算', text: '1米等于多少厘米？', answer: '100厘米' },
  { id: 54, chapter: '小学数学·单位换算', text: '1千克等于多少克？', answer: '1000克' },
  { id: 55, chapter: '小学数学·时间', text: '1小时等于多少分钟？', answer: '60分钟' },
  { id: 56, chapter: '小学数学·平均数', text: '3个数的和是24，平均数是多少？', answer: '8' },
  { id: 57, chapter: '小学数学·倍数因数', text: '12的因数有哪些？', answer: '1,2,3,4,6,12' },
  { id: 58, chapter: '小学数学·应用题', text: '鸡兔同笼，共10个头28只脚，兔有几只？', answer: '4只' },
  { id: 59, chapter: '小学数学·比例', text: '3:6化成最简整数比是？', answer: '1:2' },
  { id: 60, chapter: '小学数学·应用题', text: '一本书120页，每天看20页，几天看完？', answer: '6天' },
]

// 读取全部题目；首次访问时用种子库初始化
export function loadQuestions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_QUESTIONS))
      return [...SEED_QUESTIONS]
    }
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return [...SEED_QUESTIONS]
    return parsed
  } catch (e) {
    // localStorage 不可用或数据损坏时，降级返回种子库
    console.error('读取题库失败，使用种子库：', e)
    return [...SEED_QUESTIONS]
  }
}

// 保存全部题目
export function saveQuestions(questions) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(questions))
    return true
  } catch (e) {
    console.error('保存题库失败：', e)
    return false
  }
}

// 新增一道题，返回更新后的数组
export function addQuestion(questions, { chapter, text, answer, explanation }) {
  const nextId = questions.length ? Math.max(...questions.map((q) => q.id)) + 1 : 1
  const next = [
    ...questions,
    {
      id: nextId,
      chapter: (chapter || '').trim(),
      text: (text || '').trim(),
      answer: (answer || '').trim(),
      explanation: (explanation || '').trim(),
      updatedAt: Date.now(),
    },
  ]
  saveQuestions(next)
  return next
}

// 批量新增题目（Word 导入用），只写一次 localStorage
export function addQuestionsBatch(questions, items) {
  let maxId = questions.length ? Math.max(...questions.map((q) => q.id)) : 0
  const added = items.map((it) => ({
    id: ++maxId,
    chapter: (it.chapter || '未分类').trim(),
    text: (it.text || '').trim(),
    answer: (it.answer || '').trim(),
    explanation: (it.explanation || '').trim(),
    updatedAt: Date.now(),
  }))
  const next = [...questions, ...added]
  saveQuestions(next)
  return next
}

// 删除一道题，返回更新后的数组
export function deleteQuestion(questions, id) {
  const target = questions.find((q) => q.id === id)
  if (target) recordDeleted(questionFingerprint(target.text))
  const next = questions.filter((q) => q.id !== id)
  saveQuestions(next)
  return next
}

// ===== 风格范例（供 AI 模仿用户文风）=====
// 两组独立：feedback_samples（课后反馈）/ speech_samples（家长话术）
// 每段范例结构：{ id, text }

// 读取某一组范例数组
export function loadSamples(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch (e) {
    console.error('读取范例失败：', e)
    return []
  }
}

// 保存某一组范例数组
function saveSamples(key, samples) {
  try {
    localStorage.setItem(key, JSON.stringify(samples))
    return true
  } catch (e) {
    console.error('保存范例失败：', e)
    return false
  }
}

// 新增一段范例
export function addSample(key, samples, text) {
  const nextId = samples.length ? Math.max(...samples.map((s) => s.id)) + 1 : 1
  const next = [...samples, { id: nextId, text: text.trim() }]
  saveSamples(key, next)
  return next
}

// 删除一段范例
export function deleteSample(key, samples, id) {
  const next = samples.filter((s) => s.id !== id)
  saveSamples(key, next)
  return next
}

// ===== 跨设备删除追踪 =====
// 删除一道题时记录其指纹+时间戳，供 GitHub 同步时跨设备传播删除。
const DELETED_KEY = 'bank_deleted_v1'

export function recordDeleted(fp) {
  try {
    const raw = localStorage.getItem(DELETED_KEY)
    const map = raw ? JSON.parse(raw) : {}
    map[fp] = Date.now()
    localStorage.setItem(DELETED_KEY, JSON.stringify(map))
  } catch (e) {
    /* 忽略 */
  }
}

export function loadDeleted() {
  try {
    const raw = localStorage.getItem(DELETED_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch (e) {
    return {}
  }
}

// ===== 题目去重指纹 =====
/**
 * 生成题目的去重指纹：去掉标点/空白/特殊符号，只保留中文+字母+数字，取前40字符。
 * 用于导入时检测重复，允许轻微格式差异（多余空格、全半角标点）仍能识别为同一题。
 */
export function questionFingerprint(text) {
  return (text || '').replace(/[^一-龥a-zA-Z0-9]/g, '').slice(0, 40).toLowerCase()
}

/** 用现有题库构建指纹集合，供导入时快速查重。 */
export function buildFingerprintSet(questions) {
  return new Set((questions || []).map((q) => questionFingerprint(q.text)))
}
