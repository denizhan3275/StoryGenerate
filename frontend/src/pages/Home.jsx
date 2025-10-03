import { Link } from 'react-router-dom'
import './Home.css'

function Home({ user }) {
  return (
    <div className="home">
      <div className="home-container">
        <h1 className="home-title">Hikaye Oluşturucuya Hoş Geldiniz</h1>
        <p className="home-description">

          AI'nın yardımıyla harika hikayeler oluşturun. Karakterler ekleyin, hikayenizin uzunluğunu seçin ve AI'mızın yaratıcılığınızı geliştirmesine izin verin!
        </p>

        <div className="main-action">
          <Link
            to="/create-story"
            className="start-button"
          >
            Hikayeni Oluştur
          </Link>
        </div>

        {!user && (
          <div className="auth-prompt">
            <p>
              Hikayelerinizi kaydetmek ve quiz çözmek için <Link to="/signup">kaydolun</Link> veya <Link to="/login">giriş yapın</Link>!
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export default Home