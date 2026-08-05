// DeepSeek API 调用封装（独立模块，便于后续切换为后端代理）
//
// 【安全说明】支持两种 Key 来源：
// ① 用户运行时在「🔑 设置」中填入并存浏览器 localStorage（公网部署推荐，不进打包产物）；
// ② 打包期 .env 的 VITE_DEEPSEEK_KEY（本地开发用）。
// 这样部署到 GitHub Pages 等公网后，Key 不会泄露到网站代码里。

const API_URL = 'https://api.deepseek.com/chat/completions'
const MODEL = 'deepseek-chat'

// 统一的底层调用：发消息、处理各类错误、返回纯文本内容
async function callChat(messages, { temperature = 0.7 } = {}) {
  // 优先读用户运行时输入的 Key（存浏览器 localStorage，公网部署不会泄露）；
  // 回退到打包期 .env 的 VITE_DEEPSEEK_KEY（本地开发用）。
  const key =
    (typeof localStorage !== 'undefined' && localStorage.getItem('deepseek_key')) ||
    import.meta.env.VITE_DEEPSEEK_KEY

  if (!key || key.includes('在这里填入')) {
    throw new Error('未配置 API Key。请点击右上角「🔑 设置」，填入你的 DeepSeek API Key 后保存即可使用 AI 功能。')
  }

  let resp
  try {
    resp = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ model: MODEL, messages, temperature, stream: false }),
    })
  } catch (e) {
    // 网络层错误（含可能的 CORS 拦截）
    throw new Error('网络请求失败（可能是断网或跨域 CORS 被拦截）。请检查网络；若持续失败，需要改用后端代理转发。')
  }

  if (!resp.ok) {
    if (resp.status === 401) throw new Error('API Key 无效或已过期，请检查「🔑 设置」中填入的 Key。')
    if (resp.status === 402) throw new Error('DeepSeek 账户余额不足，请前往平台充值。')
    if (resp.status === 429) throw new Error('请求过于频繁，请稍后再试。')
    throw new Error(`接口返回错误（HTTP ${resp.status}）。`)
  }

  const data = await resp.json()
  const content = data?.choices?.[0]?.message?.content
  if (!content) throw new Error('接口返回内容为空，请重试。')
  return content
}

// 把多段风格范例拼成一段提示文字（做总长上限，防止撑爆 Prompt）
function buildStyleHint(samples, what) {
  if (!Array.isArray(samples) || samples.length === 0) return ''
  const MAX = 1500 // 范例总字数上限
  let joined = ''
  samples.forEach((s, i) => {
    const t = (s?.text || '').trim()
    if (t) joined += `【范例${i + 1}】\n${t}\n\n`
  })
  joined = joined.slice(0, MAX).trim()
  if (!joined) return ''
  return (
    `\n\n以下是老师本人写的${what}范例，请严格模仿这些范例的语气、用词习惯、句式长短和整体结构来写，` +
    `写得越像老师本人越好，不要使用生硬的套话或 AI 腔：\n${joined}\n`
  )
}

// 从模型输出里稳健地抽取 JSON（兼容被 ```json 包裹或前后有多余文字的情况）
function parseJsonLoose(text) {
  try {
    return JSON.parse(text)
  } catch {
    const match = text.match(/\{[\s\S]*\}/)
    if (match) {
      try {
        return JSON.parse(match[0])
      } catch {
        // 落到下方抛错
      }
    }
    throw new Error('AI 返回的内容不是有效 JSON，请重试。')
  }
}

/**
 * AI 备课：传入 docx 提取的文本 + 学生信息，返回 { plan, speech }
 */
export async function generateLessonPlan({ studentName, grade, docText, speechSamples }) {
  const context = (docText || '').slice(0, 3000)
  const styleHint = buildStyleHint(speechSamples, '家长话术')
  const messages = [
    {
      role: 'system',
      content:
        '你是一名经验丰富的中小学（小学、初中）家教老师助手。请根据老师提供的教学资料，为一次家教课备课。语言要浅显、贴近小学初中学生，多用鼓励式表达。',
    },
    {
      role: 'user',
      content:
        `学生姓名：${studentName || '（未填）'}\n年级：${grade || '（未填）'}\n\n` +
        `教学资料（节选）：\n${context}\n\n` +
        '请严格只返回一个 JSON 对象，不要输出任何解释性文字，格式如下：\n' +
        '{"plan": "针对本节内容的备课重点，列出核心知识点、易错点和讲解顺序", "speech": "发给家长的话术，说明本节课要讲什么、为什么重要，语气亲切专业，约100-150字"}' +
        (styleHint ? `\n\n注意：其中 speech（家长话术）字段${styleHint}` : ''),
    },
  ]
  const raw = await callChat(messages, { temperature: 0.6 })
  const obj = parseJsonLoose(raw)
  return {
    plan: obj.plan || '（AI 未返回备课重点）',
    speech: obj.speech || '（AI 未返回家长话术）',
  }
}

/**
 * 课后反馈：传入学生信息与评分，返回约 100 字的反馈文案（纯文本）
 */
export async function generateFeedback({ studentName, homework, focus, note, feedbackSamples }) {
  const hasSamples = Array.isArray(feedbackSamples) && feedbackSamples.length > 0

  let messages

  if (hasSamples) {
    // ── 有风格范例：把范例作为首要格式规范，整个 prompt 围绕模仿来写 ──
    const MAX = 2000
    let samplesText = ''
    feedbackSamples.forEach((s, i) => {
      const t = (s?.text || '').trim()
      if (t) samplesText += `【范例${i + 1}】\n${t}\n\n`
    })
    samplesText = samplesText.slice(0, MAX).trim()

    messages = [
      {
        role: 'system',
        content:
          '你是一名家教老师助手，你的唯一任务是：严格按照老师提供的范例，用完全相同的格式、分段结构、标注方式和语言风格，写这次课的反馈。' +
          '不允许改变格式，不允许使用范例里没有出现的结构或词汇风格。',
      },
      {
        role: 'user',
        content:
          `以下是老师本人写过的反馈范例，请把它作为唯一格式模板：\n\n${samplesText}\n\n` +
          `━━━\n` +
          `现在请按照以上范例完全相同的格式，写这节课的反馈。` +
          `只能改变具体内容（日期、学生姓名、本节课学的知识点、具体表现），不能改变任何格式和结构。\n\n` +
          `本节课信息：\n` +
          `学生姓名：${studentName || '（未填）'}\n` +
          `作业完成度：${homework}/5\n` +
          `课堂专注度：${focus}/5\n` +
          `本节课具体情况：${note || '（无）'}\n\n` +
          `直接输出反馈正文，不要加解释或说明。`,
      },
    ]
  } else {
    // ── 无范例：使用默认小学/初中鼓励风格 ──
    messages = [
      {
        role: 'system',
        content:
          '你是一名中小学（小学、初中）家教老师，正在给家长写课后反馈。语气亲切、真诚、鼓励为主，用词浅显。',
      },
      {
        role: 'user',
        content:
          `请为学生「${studentName || '这位同学'}」写一段约100字的课后反馈。\n` +
          `作业完成度：${homework}/5\n课堂专注度：${focus}/5\n` +
          `本节课具体情况备注：${note || '（无）'}\n\n` +
          '要求：包含1个具体的优点表扬，和1条具体、可操作的改进建议。直接输出反馈正文，不要加标题或多余说明。',
      },
    ]
  }

  return await callChat(messages, { temperature: 0.6 })
}

/**
 * AI 批量章节分类：给一批没有章节标签的题目自动打上"科目·章节"
 * questions: Array<{ text: string }>
 * 返回: Array<{ index, chapter }>
 * 每批最多 25 题，批次间顺序执行（防止并发过多）
 */
export async function classifyQuestions(questions) {
  const BATCH = 25
  const results = new Array(questions.length).fill('')

  for (let i = 0; i < questions.length; i += BATCH) {
    const batch = questions.slice(i, i + BATCH)
    const listText = batch
      .map((q, j) => `${i + j}. ${(q.text || '').replace(/\n/g, ' ').slice(0, 80)}`)
      .join('\n')

    const messages = [
      {
        role: 'system',
        content:
          '你是一名中小学及高中题目分类助手。针对每道题，判断其所属科目和章节。' +
          '科目可以是：小学数学、初中数学、高中数学、初中物理、高中物理、初中化学、高中化学、' +
          '小学生物/初中生物/高中生物、地理、历史、语文、英语 等；若无法确定年级，只用"数学""物理"等科目名，不要编造年级。' +
          '章节要简洁（2-12字），例如"二次函数"、"运动"、"浮力"、"氧化还原反应"。' +
          '只返回严格的 JSON 数组，格式：[{"index":0,"chapter":"高中数学·二次函数"},...]，不要输出任何其他内容。',
      },
      {
        role: 'user',
        content: `请分类以下题目：\n${listText}`,
      },
    ]

    try {
      const raw = await callChat(messages, { temperature: 0.1 })
      const arr = parseJsonLoose(raw)
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (typeof item.index === 'number' && item.chapter) {
            results[item.index] = item.chapter
          }
        }
      }
    } catch (e) {
      console.error(`classifyQuestions batch ${i} failed:`, e)
      // 失败的批次用兜底值，不中断整体流程
      for (let j = i; j < Math.min(i + BATCH, questions.length); j++) {
        if (!results[j]) results[j] = '待分类'
      }
    }
  }

  return results
}

/**
 * AI 识别拍照题的知识点：把 OCR 文本 + 题库现有章节列表发给模型，
 * 让它判断这道题属于哪个章节、涉及哪些知识点关键词。
 * 返回: { chapters: string[], keywords: string[] }
 *   chapters —— 尽量匹配传入的已有章节；keywords —— 具体知识点词，供本地打分排序用
 */
export async function analyzeSearchImage(ocrText, existingChapters = []) {
  const clean = (ocrText || '').replace(/\s+/g, ' ').trim().slice(0, 500)
  if (!clean) return { chapters: [], keywords: [] }

  const chapterHint = existingChapters.length
    ? `题库现有章节（请优先从中选择最匹配的1-2个）：\n${existingChapters.join('、')}\n\n`
    : ''

  const messages = [
    {
      role: 'system',
      content:
        '你是一名中小学（小学、初中）题目分析助手。给你一段可能有 OCR 识别错误的题目文字，' +
        '请判断它考查的知识点，并从题库现有章节里挑出最匹配的章节。' +
        '只返回严格的 JSON，格式：{"chapters":["初中物理·运动"],"keywords":["平均速度","路程","时间"]}。' +
        'chapters 尽量用题库已有的章节名；keywords 是3-6个具体的知识点词。不要输出任何其他内容。',
    },
    {
      role: 'user',
      content: `${chapterHint}题目文字（可能有识别错误，请结合上下文理解）：\n${clean}`,
    },
  ]

  const raw = await callChat(messages, { temperature: 0.2 })
  const obj = parseJsonLoose(raw)
  return {
    chapters: Array.isArray(obj.chapters) ? obj.chapters.filter(Boolean) : [],
    keywords: Array.isArray(obj.keywords) ? obj.keywords.filter(Boolean) : [],
  }
}