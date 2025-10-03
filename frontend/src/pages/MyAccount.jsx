import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useNavigate } from 'react-router-dom'
import './MyAccount.css'

function MyAccount({ user }) {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [username, setUsername] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    if (!user) {
      navigate('/login')
      return
    }

    getProfile()
  }, [user, navigate])

  const getProfile = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (error && error.code !== 'PGRST116') {
        throw error
      }

      if (data) {
        setProfile(data)
        setUsername(data.username || '')
        setAvatarUrl(data.avatar_url || '')
      }
    } catch (error) {
      console.error('Error loading profile:', error)
    } finally {
      setLoading(false)
    }
  }

  const updateProfile = async (e) => {
    e.preventDefault()
    setUpdating(true)

    try {
      const updates = {
        id: user.id,
        username,
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      }

      const { error } = await supabase
        .from('profiles')
        .upsert(updates)

      if (error) throw error

      setProfile({ ...profile, ...updates })
      alert('Profil başarıyla güncellendi!')
    } catch (error) {
      console.error('Error updating profile:', error)
      alert('Profil güncellenirken hata oluştu!')
    } finally {
      setUpdating(false)
    }
  }

  if (!user) {
    return null
  }

  if (loading) {
    return <div className="loading">Profil yükleniyor...</div>
  }

  return (
    <div className="account-container">
      <div className="account-form">
        <h1>Hesabım</h1>

        <form onSubmit={updateProfile}>
          <div className="form-group">
            <label htmlFor="email">E-posta</label>
            <input
              id="email"
              type="email"
              value={user.email}
              disabled
              className="disabled-input"
            />
          </div>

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



          {avatarUrl && (
            <div className="avatar-preview">
              <img src={avatarUrl} alt="Avatar preview" className="avatar-image" />
            </div>
          )}

          <button
            type="submit"
            disabled={updating}
            className="update-button"
          >
            {updating ? 'Güncelleniyor...' : 'Profili Güncelle'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default MyAccount