import { useState, useEffect } from 'react'
import Tesseract from 'tesseract.js'
import {
  loadQuestions,
  addQuestion,
  deleteQuestion,
} from '../utils/storage.js'
import { extractKeywords, filterQuestions, rankQuestions, detectQuestionType } from '../utils/keywords.js'
import { analyzeSearchImage } from '../utils/deepseek.js'
import { scheduleSync } from '../utils/githubSync.js'
import WordImport from './WordImport.jsx'
import QuestionText from './QuestionText.jsx'
import ImageEditor from './ImageEditor.jsx'
import Icon from './Icon.jsx'

export default function SearchTab() {
  const [questions, setQuestions] = useState([])
  const [keyword, setKeyword] = useState('')
  const [results, setResults] = useState([])
  const [searched, setSearched] = useState(false)

  // OCR 状态
  const [ocrBusy, setOcrBusy] = useState(false)
  const [ocrProgress, setOcrProgress] = useState(0)
  const [ocrError, setOcrError] = useState('')
  const [ocrStage, setOcrStage] = useState('')
  const [matchInfo, setMatchInfo] = useState('')

  // 裁剪编辑器
  const [editingFile, setEditingFile] = useState(null) // 待编辑的原始文件

  // 添加题目表单
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ chapter: '', text: '', answer: '' })

  useEffect(() => {
    setQuestions(loadQuestions())
  }, [])

  // 执行搜索
  function runSearch(kw) {
    const q = typeof kw === 'string' ? kw : keyword
    setResults(filterQuestions(questions, q))
    setSearched(true)
  }

  // 选图后先打开裁剪编辑器，不直接进 OCR
  function handleImage(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setOcrError('')
    setMatchInfo('')
    setEditingFile(file)
  }

  // 编辑器确认裁剪 → blob → OCR → AI 分析
  async function handleEditorConfirm(blob) {
    setEditingFile(null)
    setOcrBusy(true)
    setOcrProgress(0)
    setOcrStage('正在识别图片文字')
    let text = ''
    try {
      const { data } = await Tesseract.recognize(blob, 'chi_sim+eng', {
        logger: (m) => {
          if (m.status === 'recognizing text') setOcrProgress(Math.round(m.progress * 100))
        },
      })
      text = (data?.text || '').trim()
      if (!text) { setOcrError('没有识别到文字，换一张更清晰的图片或重新选取区域试试。'); return }
    } catch (err) {
      console.error(err)
      setOcrError('识别失败：' + (err?.message || '未知错误') + '（首次识别需联网下载中文语言包，请稍候重试）')
      return
    } finally {
      setOcrBusy(false)
    }

    setOcrStage('AI 正在分析知识点')
    setOcrBusy(true)
    try {
      const chapterList = [...new Set(questions.map((q) => q.chapter).filter(Boolean))]
      const { chapters, keywords } = await analyzeSearchImage(text, chapterList)
      const queryType = detectQuestionType(text)
      const info = [...chapters, ...keywords].filter(Boolean)
      const ranked = rankQuestions(questions, { chapters, keywords, queryType })
      setKeyword(info.join(' '))
      setResults(ranked)
      setSearched(true)
      setMatchInfo(
        (chapters.length ? `识别章节：${chapters.join('、')}` : '') +
        (keywords.length ? `　知识点：${keywords.join('、')}` : '') +
        (queryType ? `　题型：${queryType}（同类优先）` : '')
      )
      if (ranked.length === 0) setMatchInfo((m) => m + '（题库里暂无匹配，可用 Word 导入补充）')
    } catch (err) {
      console.error(err)
      const kw = extractKeywords(text)
      setKeyword(kw)
      setResults(filterQuestions(questions, kw))
      setSearched(true)
      setMatchInfo('AI 分析失败，已用本地关键词匹配：' + kw)
    } finally {
      setOcrBusy(false)
      setOcrStage('')
    }
  }

  // 添加题目
  function handleAdd() {
    if (!form.text.trim()) return
    const next = addQuestion(questions, form)
    setQuestions(next)
    setForm({ chapter: '', text: '', answer: '' })
    setShowAdd(false)
    // 若正在展示搜索结果，刷新一下
    if (searched) setResults(filterQuestions(next, keyword))
    scheduleSync() // 改动后自动推到 GitHub
  }

  // 删除题目
  function handleDelete(id) {
    const next = deleteQuestion(questions, id)
    setQuestions(next)
    if (searched) setResults(filterQuestions(next, keyword))
    scheduleSync() // 删除也会传播到云端
  }

  const list = searched ? results : questions

  return (
    <div>
      {editingFile && (
        <ImageEditor
          file={editingFile}
          onConfirm={handleEditorConfirm}
          onCancel={() => setEditingFile(null)}
        />
      )}
      <div className="card">
        <div className="search-row">
          <input
            type="text"
            placeholder="输入关键词，如：二次函数 顶点"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runSearch()}
          />
          <button className="btn btn-primary" style={{ width: 'auto' }} onClick={() => runSearch()}>
            搜索
          </button>
        </div>

        <label className="btn btn-outline btn-small" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Icon name="camera" size={14} />
          拍照识别错题
          <input
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={handleImage}
            disabled={ocrBusy}
          />
        </label>

        {ocrBusy && (
          <div className="notice notice-progress" style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
            {ocrStage === 'AI 正在分析知识点' ? (
              <>
                <Icon name="bot" size={14} />
                AI 正在分析知识点…
              </>
            ) : (
              `正在识别图片文字… ${ocrProgress}%`
            )}
          </div>
        )}
        {matchInfo && !ocrBusy && (
          <div className="notice notice-info" style={{ marginTop: 10 }}>
            {matchInfo}
          </div>
        )}
        {ocrError && (
          <div className="notice notice-error" style={{ marginTop: 10 }}>
            {ocrError}
          </div>
        )}
      </div>

      {/* 添加题目 */}
      <div className="card">
        <button
          className="btn btn-outline btn-small"
          onClick={() => setShowAdd((s) => !s)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          {showAdd ? '收起' : <><Icon name="plus" size={14} /> 添加题目</>}
        </button>

        {showAdd && (
          <div style={{ marginTop: 12 }}>
            <div className="field">
              <label>章节</label>
              <input
                type="text"
                placeholder="如：二次函数"
                value={form.chapter}
                onChange={(e) => setForm({ ...form, chapter: e.target.value })}
              />
            </div>
            <div className="field">
              <label>题干</label>
              <textarea
                placeholder="输入题目内容"
                value={form.text}
                onChange={(e) => setForm({ ...form, text: e.target.value })}
              />
            </div>
            <div className="field">
              <label>答案</label>
              <input
                type="text"
                placeholder="输入答案"
                value={form.answer}
                onChange={(e) => setForm({ ...form, answer: e.target.value })}
              />
            </div>
            <button className="btn btn-primary" onClick={handleAdd} disabled={!form.text.trim()}>
              保存到题库
            </button>
          </div>
        )}
      </div>

      {/* Word 批量导入 */}
      <WordImport questions={questions} onImport={(next) => {
        setQuestions(next)
        if (searched) setResults(filterQuestions(next, keyword))
        scheduleSync() // 批量导入后自动推到 GitHub
      }} />

      {/* 题目列表 */}
      <div className="card">
        <div className="card-title">
          {searched ? '搜索结果' : `题库（共 ${questions.length} 题）`}
        </div>

        {list.length === 0 ? (
          <div className="empty">
            {searched ? '没有找到相关题目，换个关键词试试～' : '题库为空，先添加题目吧'}
          </div>
        ) : (
          list.map((q) => (
            <div className="q-item" key={q.id}>
              <button
                className="q-delete"
                title="删除"
                onClick={() => handleDelete(q.id)}
              >
                <Icon name="x" size={12} />
              </button>
              <div className="q-tags">
                {q.chapter && <span className="q-chapter">{q.chapter}</span>}
                {q._type && <span className="q-type">{q._type}</span>}
                {q._level && <span className={`q-level q-level-${q._level}`}>匹配{q._level}</span>}
              </div>
              <QuestionText text={q.text} />
              <div className="q-answer">
                <b>答案：</b>
                {/\[\[IMG:/.test(q.answer || '')
                  ? <QuestionText text={q.answer} />
                  : (q.answer || '（无）')}
              </div>
            </div>
          ))
        )}

        {searched && list.length > 0 && (
          <div className="result-hint">已为您找到 {list.length} 道相关题</div>
        )}
      </div>
    </div>
  )
}
