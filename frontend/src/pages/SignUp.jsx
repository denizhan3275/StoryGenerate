import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { Link, useNavigate } from 'react-router-dom'
import './Auth.css'

function SignUp() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const handleSignUp = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            username,
          },
          emailRedirectTo: 'http://localhost:5173'
        }
      })

      if (error) throw error

      if (data.user) {
        if (!data.session) {
          alert('Lütfen e-postanızı kontrol edip doğrulama bağlantısına tıklayın!')
        } else {
          navigate('/')
        }
      }
    } catch (error) {
      console.error('Signup error:', error)
      if (error.message.includes('duplicate key') || error.message.includes('users_email_partial_key')) {
        setError('Bu e-posta zaten kayıtlı. Lütfen giriş yapın veya farklı bir e-posta deneyin.')
      } else if (error.message.includes('email')) {
        setError('Bu e-posta zaten kayıtlı. Lütfen giriş yapmayı deneyin.')
      } else if (error.message.includes('password')) {
        setError('Şifre en az 6 karakter olmalı.')
      } else {
        setError(error.message || 'Hesap oluşturulamadı. Lütfen tekrar deneyin.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-form">
        <h2>Kayıt Ol</h2>
        <form onSubmit={handleSignUp}>
          <div className="form-group">
            <label htmlFor="username">Kullanıcı Adı</label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="email">E-posta</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Şifre</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength="6"
            />
          </div>

          {error && <div className="error-message">{error}</div>}

          <button type="submit" disabled={loading} className="auth-button">
            {loading ? 'Hesap oluşturuluyor...' : 'Kayıt Ol'}
          </button>
        </form>

        <p className="auth-link">
          Zaten hesabın var mı? <Link to="/login">Giriş yap</Link>
        </p>
      </div>
    </div>
  )
}

export default SignUp