// 题目解析器：从 mammoth 提取的纯文本中识别题号/题干/答案/解析
// 针对中文"解析版"试卷格式（题号全角句点、答案用【答案】、解析用【详解】/【解析】等）
// 章节一律留空、needsClassify=true，交给 AI 自动分类

// 题号：1-3 位数字 + 全角．、。或半角句点；半角句点后不能紧跟数字（排除小数 0.2/1.2）
const RE_Q_START = /^\s*(\d{1,3})\s*(?:[．、。]|\.(?!\d))\s*/

// 答案标记
const RE_ANSWER = /^\s*(【答案】|答案\s*[：:]|参考答案\s*[：:]|答\s*[：:])\s*/

// 解析/分析标记 — 含实验探究题常用标记
const RE_EXPLAIN = /^\s*(【详解】|【解析】|【点睛】|【分析】|【解答】|【点评】|【实验分析】|【注意】|解析\s*[：:]|详解\s*[：:])\s*/

// 大题分区 / 章节 / 图注 / 实验结构块(不建新题，但保留图片)
const RE_SECTION = /^\s*([一二三四五六七八九十]+\s*[、.]|第[一二三四五六七八九十\d]+\s*[章节]|图\s*\d|【实验过程】|【数据记录】|【结论】|【结果】|【实验目的】|【实验器材】)/

// 有效字符：中文、英文字母、数字（用于判断行是否有意义）
function meaningfulLen(s) {
  return (s || '').replace(/[^一-龥a-zA-Z0-9]/g, '').length
}

/**
 * 预处理：把 mammoth 表格扁平化产生的"短行噪声"折叠掉。
 * 连续 2 条及以上的"短行"（有效字符 < 6）替换成一个空行，
 * 使解析器把它们当作段落分隔而不是正常内容追加进题目里。
 */
function collapseTableNoise(text) {
  const lines = (text || '').split(/\r?\n/)
  const out = []
  let shortRun = 0
  for (const line of lines) {
    const ml = meaningfulLen(line.trim())
    // 空行：重置短行计数
    if (!line.trim()) { shortRun = 0; out.push(line); continue }
    // 短行（含图片占位符的行不算短行）
    if (ml < 6 && !/\[\[IMG:/.test(line)) {
      shortRun++
      if (shortRun === 1) out.push(line)  // 保留第一条（可能是合法的短答案）
      // 第2条起视为表格噪声，跳过（用空行代替）
      else out.push('')
    } else {
      if (shortRun > 1) out.push('')  // 短行块结束后补一个空行，确保状态重置
      shortRun = 0
      out.push(line)
    }
  }
  return out.join('\n')
}

/**
 * 把 mammoth 的 HTML 输出转成纯文本，并保留图片占位符 [[IMG:n]]。
 */
export function htmlToTextWithImageTokens(html) {
  let s = html || ''
  s = s.replace(/<\/(p|div|h\d|li|tr)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n')
  s = s.replace(/<img[^>]*alt="(\[\[IMG:\d+\]\])"[^>]*>/gi, ' $1 ')
  s = s.replace(/<[^>]+>/g, '')
  s = s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
       .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  return s
}

/**
 * 把文本解析成题目数组
 * 返回：Array<{ chapter:'', text, answer, explanation, needsClassify:true }>
 */
export function parseQuestionsFromText(rawText) {
  // 先折叠表格噪声短行
  const cleaned = collapseTableNoise(rawText)
  const lines = cleaned.split(/\r?\n/)
  const out = []
  let cur = null
  let state = 'idle' // idle | q | answer | explain

  function flush() {
    if (cur && cur.text.trim()) {
      out.push({
        chapter: '',
        text: cur.text.trim(),
        answer: cur.answer.trim(),
        explanation: cur.explanation.trim(),
        needsClassify: true,
      })
    }
    cur = null
  }

  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue

    if (RE_Q_START.test(line)) {
      flush()
      cur = { text: line.replace(RE_Q_START, '').trim(), answer: '', explanation: '' }
      state = 'q'
      continue
    }
    if (RE_ANSWER.test(line)) {
      if (!cur) continue
      cur.answer = line.replace(RE_ANSWER, '').trim()
      state = 'answer'
      continue
    }
    if (RE_EXPLAIN.test(line)) {
      if (!cur) continue
      cur.explanation = line.replace(RE_EXPLAIN, '').trim()
      state = 'explain'
      continue
    }
    if (RE_SECTION.test(line)) {
      if (cur) {
        const imgs = line.match(/\[\[IMG:\d+\]\]/g)
        if (imgs) cur.text += '\n' + imgs.join(' ')
      }
      state = 'idle'
      continue
    }
    if (cur) {
      if (state === 'q') cur.text += '\n' + line
      else if (state === 'answer') cur.answer += '\n' + line
      else if (state === 'explain') cur.explanation += '\n' + line
    }
  }

  flush()

  // 过滤题干有效字符不足5个的伪题（表格残留、单元格噪声等）
  return out.filter((q) => {
    const clean = q.text.replace(/\[\[IMG:[^\]]+\]\]/g, '').trim()
    return meaningfulLen(clean) >= 5
  })
}
