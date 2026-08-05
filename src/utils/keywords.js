// OCR 文本关键词提取：把识别出的整段文字变成能匹配题库的关键词

// 常见学科章节词（命中优先作为关键词）
const CHAPTER_TERMS = [
  // 数学
  '二次函数', '一次函数', '反比例函数', '三角函数', '正弦', '余弦', '正切',
  '顶点', '对称轴', '抛物线', '交点', '方程', '不等式', '因式分解',
  '分式', '根号', '几何', '三角形', '圆', '相似', '全等', '勾股',
  '概率', '统计', '平均数', '分数', '小数', '百分数', '面积', '周长', '体积',
  '四则运算', '简便运算', '因数', '倍数', '比例', '应用题', '单位换算', '正方体', '长方形',
  // 物理
  '运动', '速度', '平均速度', '测量', '刻度尺', '重力', '质量', '密度',
  '压强', '压力', '浮力', '电流', '电压', '电阻', '欧姆', '电功率', '电路',
  '串联', '并联', '光', '平面镜', '成像', '声音', '功', '杠杆', '比热容', '热量',
]

// 停用词（无搜索意义）
const STOP_WORDS = new Set([
  '的', '是', '在', '了', '和', '与', '为', '等于', '多少', '求', '解',
  '下列', '已知', '如图', '则', '及', '或', '把', '将', '请', '写出',
])

// 去掉标点/空白，只保留中英文数字
function stripPunctuation(str) {
  return str.replace(/[^一-龥a-zA-Z0-9]/g, ' ')
}

// 关键词兜底分类词表：term → 学科。用于 AI 分类失败 / 未配置 Key 时近似归类，
// 避免整批题目落入"待分类"。运行时取"命中的最长 term"（最具体），返回「学科·term」。
const SUBJECT_TERMS = [
  // 数学（具体概念优先）
  ['二次函数', '数学'], ['一次函数', '数学'], ['反比例函数', '数学'],
  ['三角函数', '数学'], ['正弦', '数学'], ['余弦', '数学'], ['正切', '数学'],
  ['抛物线', '数学'], ['对称轴', '数学'], ['因式分解', '数学'], ['不等式', '数学'],
  ['勾股定理', '数学'], ['相似', '数学'], ['全等', '数学'], ['几何体', '数学'],
  ['概率', '数学'], ['统计', '数学'], ['平均数', '数学'], ['导数', '数学'],
  ['数列', '数学'], ['向量', '数学'], ['复数', '数学'], ['圆锥曲线', '数学'],
  ['函数', '数学'], ['方程', '数学'], ['分式', '数学'], ['几何', '数学'],
  ['三角形', '数学'], ['圆', '数学'], ['面积', '数学'], ['体积', '数学'],
  ['小数', '数学'], ['分数', '数学'], ['百分数', '数学'], ['比例', '数学'],
  ['因数', '数学'], ['倍数', '数学'], ['四则运算', '数学'], ['简便运算', '数学'],
  // 物理
  ['重力', '物理'], ['密度', '物理'], ['压强', '物理'], ['浮力', '物理'],
  ['电流', '物理'], ['电压', '物理'], ['电阻', '物理'], ['欧姆', '物理'],
  ['电功率', '物理'], ['电路', '物理'], ['串联', '物理'], ['并联', '物理'],
  ['杠杆', '物理'], ['比热容', '物理'], ['热量', '物理'], ['牛顿', '物理'],
  ['机械能', '物理'], ['磁场', '物理'], ['电磁波', '物理'], ['反射', '物理'],
  ['折射', '物理'], ['凸透镜', '物理'], ['速度', '物理'], ['运动', '物理'],
  ['质量', '物理'], ['力', '物理'],
  // 化学
  ['化学方程式', '化学'], ['质量守恒', '化学'], ['化合价', '化学'],
  ['酸碱', '化学'], ['溶液', '化学'], ['氧化', '化学'], ['还原', '化学'],
  ['催化剂', '化学'], ['燃烧', '化学'], ['分子', '化学'], ['原子', '化学'],
  ['元素', '化学'], ['离子', '化学'], ['化学', '化学'],
  // 生物
  ['细胞', '生物'], ['光合作用', '生物'], ['呼吸', '生物'], ['遗传', '生物'],
  ['DNA', '生物'], ['酶', '生物'], ['生态系统', '生物'],
  // 地理
  ['经线', '地理'], ['纬线', '地理'], ['气候', '地理'], ['板块', '地理'],
  ['地形', '地理'], ['洋流', '地理'],
  // 历史
  ['朝代', '历史'], ['改革', '历史'], ['战争', '历史'], ['革命', '历史'],
  // 语文 / 英语
  ['文言文', '语文'], ['作文', '语文'], ['阅读理解', '语文'], ['古诗', '语文'],
  ['语法', '英语'], ['单词', '英语'], ['阅读', '英语'],
]

/**
 * 关键词兜底分类：不依赖 AI / API Key。
 * 返回形如 "数学·二次函数" 的章节字符串；识别不出返回 ''。
 * 取命中里"最长 term"（最具体概念）作为章节，避免被"力/运动"等宽泛词覆盖具体概念。
 */
export function classifyByKeyword(text) {
  const t = (text || '').replace(/\[\[IMG:[^\]]+\]\]/g, '').replace(/\s+/g, '')
  if (!t) return ''
  let best = null
  for (const [term, subject] of SUBJECT_TERMS) {
    if (t.includes(term)) {
      if (!best || term.length > best.term.length) best = { term, subject }
    }
  }
  return best ? `${best.subject}·${best.term}` : ''
}

/**
 * 从 OCR 文本提取关键词字符串（用空格连接），供搜索框使用。
 * 策略：先命中章节专有名词，再补充较长的中文片段，最后兜底取前若干字。
 */
export function extractKeywords(ocrText) {
  if (!ocrText) return ''
  const cleaned = stripPunctuation(ocrText).trim()
  if (!cleaned) return ''

  const hits = new Set()

  // 1. 命中章节专有名词
  for (const term of CHAPTER_TERMS) {
    if (cleaned.includes(term)) hits.add(term)
  }

  // 2. 补充：按空白切分后，取长度>=2且非停用词的中文片段
  const segments = cleaned.split(/\s+/).filter(Boolean)
  for (const seg of segments) {
    if (hits.size >= 5) break
    if (seg.length >= 2 && !STOP_WORDS.has(seg) && /[一-龥]/.test(seg)) {
      hits.add(seg)
    }
  }

  // 3. 兜底：一个关键词都没提到，就用清洗后的前 10 个字
  if (hits.size === 0) {
    return cleaned.replace(/\s+/g, '').slice(0, 10)
  }

  return Array.from(hits).join(' ')
}

/**
 * 用关键词字符串过滤题库。
 * 把关键词按空格拆开，任一关键词命中题干或章节即算匹配（包含式模糊匹配）。
 */
export function filterQuestions(questions, keywordStr) {
  const kw = (keywordStr || '').trim()
  if (!kw) return questions
  const terms = kw.split(/\s+/).filter(Boolean)
  if (!terms.length) return questions

  return questions.filter((q) => {
    const haystack = `${q.chapter} ${q.text} ${q.answer}`
    return terms.some((t) => haystack.includes(t))
  })
}

/**
 * 识别题型（选择/填空/判断/实验探究/计算/应用/解答）。
 * 结构性特征（选项、下划线空）最可靠，优先判断；语义特征其次；兜底按长度。
 * 返回题型字符串，识别不出返回 ''。
 */
export function detectQuestionType(text) {
  const t = (text || '').trim()
  if (!t) return ''

  // 选择题：出现 2 个及以上 A/B/C/D 选项标记
  const optionCount = (t.match(/[ABCD]\s*[．.、]/g) || []).length
  if (optionCount >= 2) return '选择题'

  // 填空题：2+ 连续下划线，或含"填空"且有括号空
  if (/[_＿]{2,}/.test(t) || (/填空/.test(t) && /[（(]\s*[）)]/.test(t))) return '填空题'

  // 判断题：判断/打勾叉/正误
  if (/判断|打["“]?[√对]|[（(]\s*[）)]\s*$/.test(t) && /对|错|正确|√|×/.test(t)) return '判断题'
  if (/判断题|判断下列|判断正误/.test(t)) return '判断题'

  // 实验探究题
  if (/实验|探究|如图.*装置|记录.*数据|测得|读数/.test(t)) return '实验探究题'

  // 计算题
  if (/计算|求[出解]?.*[值大小速度电流电压电阻功率面积周长体积路程时间质量密度]/.test(t)) return '计算题'

  // 应用题（小学常见：情境 + 求）
  if (/(小明|小红|小华|小刚|甲|乙|一辆|一列|一个|某)/.test(t) && /(多少|几[个只件本米元]|求|一共|剩)/.test(t)) return '应用题'

  // 兜底：较长题干按解答题
  if (t.length > 40) return '解答题'
  return ''
}

// 把一段中文切成二字片段（bigram），用于模糊相关度计算
function toBigrams(str) {
  const s = (str || '').replace(/[^一-龥a-zA-Z0-9]/g, '')
  const grams = new Set()
  for (let i = 0; i < s.length - 1; i++) grams.add(s.slice(i, i + 2))
  if (s.length === 1) grams.add(s)
  return grams
}

/**
 * 按相关度给题库排序（供 AI 拍照搜题用）。
 * chapters —— AI 判断的章节（权重最高）；keywords —— AI 提取的知识点词；
 * queryType —— 拍照题的题型（同类型题目优先）。
 * 打分规则：章节完全命中 +10；章节部分命中 +5；关键词整词命中 +3；
 *          bigram 模糊重合兜底加分；题型相同 +7（强优先但不完全压过相关度）。
 * 返回：得分 > 0 的题，按分数从高到低排；每题带 _score / _level / _type 元信息。
 */
export function rankQuestions(questions, { chapters = [], keywords = [], queryType = '' }) {
  const chaps = chapters.filter(Boolean)
  const kws = keywords.filter(Boolean)
  if (!chaps.length && !kws.length) return []

  // 预算关键词的 bigram 集合
  const kwGrams = new Set()
  kws.forEach((k) => toBigrams(k).forEach((g) => kwGrams.add(g)))

  const scored = questions.map((q) => {
    let score = 0
    const chapter = q.chapter || ''
    const haystack = `${chapter} ${q.text} ${q.answer}`

    // 章节匹配
    for (const c of chaps) {
      if (chapter === c) score += 10
      else {
        const cName = c.includes('·') ? c.split('·').pop() : c
        if (cName && (chapter.includes(cName) || cName.includes(chapter.split('·').pop() || ''))) score += 5
      }
    }

    // 关键词整词命中
    for (const k of kws) {
      if (k && haystack.includes(k)) score += 3
    }

    // bigram 模糊重合（兜底：OCR 错字或半道题）
    if (kwGrams.size) {
      const qGrams = toBigrams(`${chapter}${q.text}`)
      let overlap = 0
      qGrams.forEach((g) => { if (kwGrams.has(g)) overlap++ })
      if (overlap) score += Math.min(overlap, 4)
    }

    // 题型相同：显著加分，让同类型题优先靠前（但相关度仍是主导）
    const qType = detectQuestionType(q.text)
    const relScore = score // 未含题型分的"内容相关度"，用于过滤空匹配
    if (queryType && qType === queryType && score > 0) score += 7

    return { q, score, relScore, qType }
  })

  const kept = scored.filter((s) => s.relScore > 0)
  if (!kept.length) return []

  const maxScore = Math.max(...kept.map((s) => s.score))
  const level = (s) => {
    const r = s.score / maxScore
    if (r >= 0.7) return '高'
    if (r >= 0.4) return '中'
    return '低'
  }

  return kept
    .sort((a, b) => b.score - a.score)
    .map((s) => ({ ...s.q, _score: s.score, _level: level(s), _type: s.qType }))
}
