import { useState, useEffect, useMemo } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { 
  Wallet, LayoutDashboard, ArrowLeftRight, CreditCard, LogOut, 
  FileText, TrendingUp, TrendingDown, Edit2, Trash2, X, Plus, RefreshCw
} from 'lucide-react'
import { format, parseISO, isSameMonth, subMonths } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts'
import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'
import './index.css'

const CATEGORIES = [
  { id: 'alimentacao', label: 'Alimentação', color: '#f59e0b', icon: 'icon-contas' },
  { id: 'contas', label: 'Contas', color: '#3b82f6', icon: 'icon-contas' },
  { id: 'educacao', label: 'Educação', color: '#14b8a6', icon: 'icon-educacao' },
  { id: 'transporte', label: 'Transporte', color: '#6366f1', icon: 'icon-transporte' },
  { id: 'lazer', label: 'Lazer', color: '#d946ef', icon: 'icon-educacao' },
  { id: 'investimento', label: 'Investimento', color: '#8b5cf6', icon: 'icon-investimento' },
  { id: 'freelance', label: 'Freelance', color: '#0ea5e9', icon: 'icon-freelance' },
  { id: 'outros', label: 'Outros', color: '#94a3b8', icon: 'icon-contas' },
]

function App() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [transactions, setTransactions] = useState([])
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState('expense') // 'expense', 'income', 'installment', 'recurring'
  const [isExporting, setIsExporting] = useState(false)
  
  // Modal Form State
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(new Date().toISOString().split('T')[0])
  const [category, setCategory] = useState('outros')
  const [installments, setInstallments] = useState('2')
  const [recurringMonths, setRecurringMonths] = useState('12')

  useEffect(() => {
    const saved = localStorage.getItem('finances_data')
    if (saved) {
      setTransactions(JSON.parse(saved))
    }
  }, [])

  const saveTransactions = (newTransactions) => {
    setTransactions(newTransactions)
    localStorage.setItem('finances_data', JSON.stringify(newTransactions))
  }

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)
  }

  const handleSave = (e) => {
    e.preventDefault()
    if (!title || !amount) return

    const baseAmount = parseFloat(amount)
    let newTransactions = [...transactions]
    const baseDate = parseISO(date)

    if (modalMode === 'installment') {
      const numInstallments = parseInt(installments)
      const installmentAmount = baseAmount / numInstallments
      const groupId = uuidv4()

      for (let i = 0; i < numInstallments; i++) {
        const instDate = new Date(baseDate)
        instDate.setMonth(instDate.getMonth() + i)
        
        newTransactions.push({
          id: uuidv4(),
          groupId,
          title,
          amount: installmentAmount,
          type: 'expense',
          date: instDate.toISOString(),
          category,
          isInstallment: true,
          currentInstallment: i + 1,
          totalInstallments: numInstallments,
        })
      }
    } else if (modalMode === 'recurring') {
      const numMonths = parseInt(recurringMonths)
      const groupId = uuidv4()

      for (let i = 0; i < numMonths; i++) {
        const recDate = new Date(baseDate)
        recDate.setMonth(recDate.getMonth() + i)
        
        newTransactions.push({
          id: uuidv4(),
          groupId,
          title,
          amount: baseAmount,
          type: 'expense',
          date: recDate.toISOString(),
          category,
          isRecurring: true,
        })
      }
    } else {
      newTransactions.push({
        id: uuidv4(),
        title,
        amount: baseAmount,
        type: modalMode,
        date: baseDate.toISOString(),
        category,
        isInstallment: false,
        isRecurring: false
      })
    }

    saveTransactions(newTransactions)
    setIsModalOpen(false)
    resetForm()
  }

  const resetForm = () => {
    setTitle('')
    setAmount('')
    setDate(new Date().toISOString().split('T')[0])
    setCategory('outros')
    setInstallments('2')
    setRecurringMonths('12')
    setModalMode('expense')
  }

  const handleDelete = (id) => {
    saveTransactions(transactions.filter(t => t.id !== id))
  }

  const handleExportPDF = async () => {
    const element = document.getElementById('dashboard-content')
    if (!element) return
    setIsExporting(true)
    
    try {
      const canvas = await html2canvas(element, { scale: 2, useCORS: true, backgroundColor: '#fafbfc' })
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF('p', 'mm', 'a4')
      
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width
      
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight)
      pdf.save(`Resumo_Mes_${format(today, 'MMM_yyyy', {locale: ptBR})}.pdf`)
    } catch (err) {
      console.error("Erro ao gerar PDF:", err)
      alert("Houve um problema ao exportar o PDF.")
    } finally {
      setIsExporting(false)
    }
  }

  // --- DASHBOARD DATA CALCS ---
  const today = new Date()
  const currentMonthTx = transactions.filter(t => isSameMonth(parseISO(t.date), today))
  
  const totalInc = currentMonthTx.filter(t => t.type === 'income').reduce((acc, t) => acc + t.amount, 0)
  const totalExp = currentMonthTx.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0)
  const balance = totalInc - totalExp

  // Category Pie Chart
  const expensesByCategory = currentMonthTx.filter(t => t.type === 'expense').reduce((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + t.amount
    return acc
  }, {})

  const pieData = Object.entries(expensesByCategory)
    .map(([catId, amount]) => {
      const cat = CATEGORIES.find(c => c.id === catId)
      return { name: cat?.label || catId, value: amount, color: cat?.color || '#94a3b8' }
    })
    .sort((a, b) => b.value - a.value)

  // Last 6 months bar chart
  const barData = useMemo(() => {
    const data = []
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(today, i)
      const monthStr = format(d, 'MMM', { locale: ptBR })
      const tx = transactions.filter(t => isSameMonth(parseISO(t.date), d))
      data.push({
        name: monthStr,
        Receitas: tx.filter(t => t.type === 'income').reduce((a, b) => a + b.amount, 0),
        Despesas: tx.filter(t => t.type === 'expense').reduce((a, b) => a + b.amount, 0)
      })
    }
    return data
  }, [transactions])

  const renderIcon = (type, categoryId) => {
    const cat = CATEGORIES.find(c => c.id === categoryId)
    const iconClass = cat ? cat.icon : 'icon-contas'
    return (
      <div className={`tx-icon ${iconClass}`}>
        {type === 'income' ? <TrendingUp size={18} /> : <FileText size={18} />}
      </div>
    )
  }

  const getCategoryLabel = (id) => CATEGORIES.find(c => c.id === id)?.label || 'Outros'

  // TRANSACTIONS TAB LOGIC
  const [searchTerm, setSearchTerm] = useState('')
  const groupedTransactions = useMemo(() => {
    let filtered = transactions.filter(t => t.title.toLowerCase().includes(searchTerm.toLowerCase()))
    filtered.sort((a, b) => parseISO(b.date) - parseISO(a.date))
    
    const groups = {}
    filtered.forEach(t => {
      const dateStr = format(parseISO(t.date), "dd 'DE' MMMM", { locale: ptBR }).toUpperCase()
      if (!groups[dateStr]) groups[dateStr] = []
      groups[dateStr].push(t)
    })
    return groups
  }, [transactions, searchTerm])

  const getPlaceholder = () => {
    switch(modalMode) {
      case 'income': return 'Ex: Salário, Rendimento...';
      case 'installment': return 'Ex: Compra do Celular';
      case 'recurring': return 'Ex: Conta de Luz, Internet...';
      default: return 'Ex: Mercado, Uber...';
    }
  }

  const renderModal = () => {
    if (!isModalOpen) return null
    return (
      <div className="modal-overlay">
        <div className="modal-content">
          <div className="modal-header">
            <h2>Nova Transação</h2>
            <X size={20} style={{cursor: 'pointer'}} onClick={() => setIsModalOpen(false)} />
          </div>
          
          <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
            <label style={{display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.85rem'}}>
              <input type="radio" checked={modalMode==='expense'} onChange={()=>setModalMode('expense')} /> Despesa
            </label>
            <label style={{display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.85rem'}}>
              <input type="radio" checked={modalMode==='income'} onChange={()=>setModalMode('income')} /> Receita
            </label>
            <label style={{display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.85rem'}}>
              <input type="radio" checked={modalMode==='installment'} onChange={()=>setModalMode('installment')} /> Parcelamento
            </label>
            <label style={{display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.85rem'}}>
              <input type="radio" checked={modalMode==='recurring'} onChange={()=>setModalMode('recurring')} /> Fixa/Recorrente
            </label>
          </div>

          <form onSubmit={handleSave}>
            <div className="form-group">
              <label>Descrição</label>
              <input required value={title} onChange={e=>setTitle(e.target.value)} placeholder={getPlaceholder()} />
            </div>
            
            <div className="form-group">
              <label>{modalMode === 'installment' ? 'Valor Total da Compra' : 'Valor'}</label>
              <input required type="number" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00" />
            </div>
            
            {modalMode === 'installment' && (
              <div className="form-group">
                <label>Número de Parcelas</label>
                <input required type="number" min="2" value={installments} onChange={e=>setInstallments(e.target.value)} />
              </div>
            )}

            {modalMode === 'recurring' && (
              <div className="form-group">
                <label>Projetar por quantos meses?</label>
                <input required type="number" min="1" max="120" value={recurringMonths} onChange={e=>setRecurringMonths(e.target.value)} />
              </div>
            )}

            <div className="form-group">
              <label>Data</label>
              <input type="date" required value={date} onChange={e=>setDate(e.target.value)} />
            </div>
            
            <div className="form-group">
              <label>Categoria</label>
              <select value={category} onChange={e=>setCategory(e.target.value)}>
                {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>

            <button type="submit" className="btn-black" style={{width: '100%', marginTop: '1rem', justifyContent: 'center'}}>
              Salvar
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <>
      <nav className="navbar">
        <div className="nav-brand">
          <Wallet size={24} /> FinOrg
        </div>
        <div className="nav-menu">
          <div className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>
            <LayoutDashboard size={18} /> Dashboard
          </div>
          <div className={`nav-item ${activeTab === 'transacoes' ? 'active' : ''}`} onClick={() => setActiveTab('transacoes')}>
            <ArrowLeftRight size={18} /> Transações
          </div>
          <div className={`nav-item ${activeTab === 'parcelamentos' ? 'active' : ''}`} onClick={() => setActiveTab('parcelamentos')}>
            <CreditCard size={18} /> Parcelamentos
          </div>
        </div>
        <div className="nav-right">
          <LogOut size={16} /> Sair
        </div>
      </nav>

      <div className="container" id="dashboard-content">
        {activeTab === 'dashboard' && (
          <>
            <div className="page-header" data-html2canvas-ignore="true">
              <div className="page-title">
                <h1>Olá 👋</h1>
                <p>Aqui está o resumo do mês</p>
              </div>
              <button className="btn-outline" onClick={handleExportPDF} disabled={isExporting}>
                {isExporting ? <RefreshCw size={16} className="spin" /> : <FileText size={16} />}
                {isExporting ? 'Exportando...' : 'Exportar PDF'}
              </button>
            </div>

            <div className="hero-card">
              <div className="hero-label">Saldo do mês</div>
              <div className="hero-value">{formatCurrency(balance)}</div>
              <div className="hero-splits">
                <div className="hero-split-box">
                  <div className="split-label inc"><TrendingUp size={16}/> RECEITAS</div>
                  <div className="split-value">{formatCurrency(totalInc)}</div>
                </div>
                <div className="hero-split-box">
                  <div className="split-label exp"><TrendingDown size={16}/> DESPESAS</div>
                  <div className="split-value">{formatCurrency(totalExp)}</div>
                </div>
              </div>
            </div>

            <div className="widget-grid">
              <div className="widget">
                <h3>Gastos por categoria</h3>
                {pieData.length > 0 ? (
                  <div style={{display: 'flex', alignItems: 'center', gap: '2rem'}}>
                    <div style={{width: '120px', height: '120px'}}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={pieData} innerRadius={40} outerRadius={60} paddingAngle={2} dataKey="value">
                            {pieData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="cat-legend" style={{flex: 1}}>
                      {pieData.map(d => (
                        <div key={d.name} className="cat-item">
                          <div className="cat-label">
                            <div className="cat-dot" style={{background: d.color}}></div>
                            {d.name}
                          </div>
                          <div className="cat-val">{((d.value/totalExp)*100).toFixed(0)}%</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-secondary">Sem gastos neste mês.</div>
                )}
              </div>
              <div className="widget">
                <h3>Últimos 6 meses</h3>
                <div style={{height: '160px', width: '100%'}}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={barData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#94a3b8'}} />
                      <RechartsTooltip cursor={{fill: 'transparent'}} />
                      <Bar dataKey="Despesas" fill="#111827" radius={[4, 4, 0, 0]} maxBarSize={20} />
                      <Bar dataKey="Receitas" fill="#fbc02d" radius={[4, 4, 0, 0]} maxBarSize={20} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div style={{display: 'flex', gap: '1rem', marginTop: '1rem', fontSize: '0.8rem'}}>
                  <div style={{display:'flex', alignItems:'center', gap:'0.25rem'}}><div className="cat-dot" style={{background: '#fbc02d'}}></div> Receitas</div>
                  <div style={{display:'flex', alignItems:'center', gap:'0.25rem'}}><div className="cat-dot" style={{background: '#111827'}}></div> Despesas</div>
                </div>
              </div>
            </div>

            <div className="section-header" data-html2canvas-ignore="true">
              <h3>Transações recentes</h3>
              <div className="link" onClick={() => setActiveTab('transacoes')}>Ver todas →</div>
            </div>
            
            <div className="tx-list">
              {currentMonthTx.sort((a,b) => parseISO(b.date) - parseISO(a.date)).slice(0, 5).map(tx => (
                <div key={tx.id} className="tx-item">
                  <div className="tx-left">
                    {renderIcon(tx.type, tx.category)}
                    <div>
                      <div className="tx-title">{tx.title}</div>
                      <div className="tx-meta">
                        {format(parseISO(tx.date), "dd MMM", {locale: ptBR})} · {getCategoryLabel(tx.category)}
                        {tx.isRecurring && (
                          <span className="badge" style={{background: '#f1f5f9', color: '#475569', marginLeft: '8px'}}>
                            <RefreshCw size={10} style={{display:'inline', marginRight:'2px'}}/> Fixa
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className={`tx-val ${tx.type === 'income' ? 'inc' : 'exp'}`}>
                    {tx.type === 'income' ? '↗' : '↘'} {formatCurrency(tx.amount)}
                  </div>
                </div>
              ))}
              {currentMonthTx.length === 0 && <div className="text-secondary text-center py-4">Nenhuma transação</div>}
            </div>
          </>
        )}

        {activeTab === 'transacoes' && (
          <>
            <div className="page-header">
              <div className="page-title">
                <h1>Transações</h1>
                <p>Gerencie suas receitas e despesas</p>
              </div>
              <button className="btn-black" onClick={() => setIsModalOpen(true)}>
                <Plus size={16} /> Nova
              </button>
            </div>

            <div className="filters">
              <input 
                type="text" 
                className="input-box" 
                placeholder="Buscar..." 
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>

            {Object.keys(groupedTransactions).length === 0 ? (
              <div className="empty-state">
                <FileText size={40} />
                <p>Nenhuma transação encontrada</p>
              </div>
            ) : (
              Object.keys(groupedTransactions).map(dateStr => (
                <div key={dateStr}>
                  <div className="date-group">{dateStr}</div>
                  <div className="tx-list">
                    {groupedTransactions[dateStr].map(tx => (
                      <div key={tx.id} className="tx-item">
                        <div className="tx-left">
                          {renderIcon(tx.type, tx.category)}
                          <div>
                            <div className="tx-title">{tx.title}</div>
                            <div className="tx-meta">
                              {getCategoryLabel(tx.category)}
                              {tx.isInstallment && (
                                <span className="badge installment" style={{marginLeft: '8px'}}>
                                  Parcela {tx.currentInstallment} de {tx.totalInstallments}
                                </span>
                              )}
                              {tx.isRecurring && (
                                <span className="badge" style={{background: '#f1f5f9', color: '#475569', marginLeft: '8px'}}>
                                  <RefreshCw size={10} style={{display:'inline', marginRight:'2px'}}/> Fixa
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="tx-right">
                          <div className={`tx-val ${tx.type === 'income' ? 'inc' : 'exp'}`}>
                            {tx.type === 'income' ? '↗' : '↘'} {formatCurrency(tx.amount)}
                          </div>
                          <div className="tx-actions">
                            <Edit2 size={16} />
                            <Trash2 size={16} className="delete" onClick={() => handleDelete(tx.id)} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {activeTab === 'parcelamentos' && (
          <>
            <div className="page-header">
              <div className="page-title">
                <h1>Contas Recorrentes e Parcelas</h1>
                <p>Acompanhe suas compras de longo prazo</p>
              </div>
              <button className="btn-black" onClick={() => { setModalMode('installment'); setIsModalOpen(true); }}>
                <Plus size={16} /> Novo
              </button>
            </div>

            {transactions.filter(t => t.isInstallment || t.isRecurring).length === 0 ? (
              <div className="empty-state">
                <CreditCard size={40} />
                <p>Nenhuma conta longa registrada</p>
                <a onClick={() => { setModalMode('recurring'); setIsModalOpen(true); }}>Adicionar primeira</a>
              </div>
            ) : (
              <div className="tx-list">
                {transactions.filter(t => (t.isInstallment && t.currentInstallment === 1) || (t.isRecurring && isSameMonth(parseISO(t.date), parseISO(transactions.find(x => x.groupId === t.groupId)?.date)))).map(tx => {
                  const total = tx.isInstallment ? (tx.amount * tx.totalInstallments) : tx.amount;
                  return (
                    <div key={tx.id} className="tx-item">
                      <div className="tx-left">
                        {renderIcon(tx.type, tx.category)}
                        <div>
                          <div className="tx-title">{tx.title}</div>
                          <div className="tx-desc">
                            {tx.isInstallment 
                              ? `${tx.totalInstallments} parcelas de ${formatCurrency(tx.amount)}`
                              : `Conta Fixa - ${formatCurrency(tx.amount)} por mês`}
                          </div>
                        </div>
                      </div>
                      <div className="tx-right">
                        <div className="tx-val exp">{tx.isInstallment ? `Total: ${formatCurrency(total)}` : formatCurrency(tx.amount)}</div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>

      {renderModal()}
    </>
  )
}

export default App
