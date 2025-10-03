import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import './Header.css'

function Header({ user }) {
  const handleSignOut = async () => {
    await supabase.auth.signOut()
  }

  return (
    <header className="header">
      <div className="header-container">
        <div className="logo">
          <Link to="/" className="logo-button">Hikaye Oluşturucu</Link>
        </div>

        <nav className="nav-buttons">
          {user ? (
            <>
              <Link to="/favorites" className="nav-button">Favorilerim</Link>
              <Link to="/leaderboard" className="nav-button">Liderlik Tablosu</Link>
              <Link to="/account" className="nav-button">Hesabım</Link>
              <button onClick={handleSignOut} className="nav-button logout-button">
                Çıkış Yap
              </button>
            </>
          ) : (
            <>
              <Link to="/leaderboard" className="nav-button">Liderlik Tablosu</Link>
              <Link to="/login" className="nav-button">Giriş Yap</Link>
              <Link to="/signup" className="nav-button">Kaydol</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

export default Header