import { Component } from 'react'
import Icon from './Icon.jsx'

// 错误边界：任何子组件渲染报错时，显示错误信息而不是整页空白
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('页面渲染出错：', error, info)
  }

  handleReset = () => {
    this.setState({ error: null })
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 16, margin: 12, border: '1px solid #f5c6cb', background: '#fdecea', borderRadius: 8 }}>
          <div style={{ fontWeight: 'bold', color: '#c0392b', marginBottom: 8, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Icon name="sad" size={18} />
            这个页面出错了
          </div>
          <div style={{ fontSize: 13, color: '#555', whiteSpace: 'pre-wrap', wordBreak: 'break-all', marginBottom: 10 }}>
            {String(this.state.error?.message || this.state.error)}
          </div>
          <button
            onClick={this.handleReset}
            style={{ padding: '6px 14px', border: 'none', borderRadius: 6, background: '#5b7cfa', color: '#fff', cursor: 'pointer' }}
          >
            重试
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
