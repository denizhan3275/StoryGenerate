import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import './Quiz.css'

function Quiz({ user }) {
  const { storyId } = useParams()
  const navigate = useNavigate()
  const [quiz, setQuiz] = useState(null)
  const [currentQuestion, setCurrentQuestion] = useState(0)
  const [answers, setAnswers] = useState([])
  const [timeLeft, setTimeLeft] = useState(300) // 5 minutes
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [quizCompleted, setQuizCompleted] = useState(false)
  const [results, setResults] = useState(null)

  useEffect(() => {
    if (!user) {
      navigate('/login')
      return
    }

    generateQuiz()
  }, [user, storyId, navigate])

  useEffect(() => {
    if (timeLeft > 0 && !quizCompleted) {
      const timer = setTimeout(() => setTimeLeft(timeLeft - 1), 1000)
      return () => clearTimeout(timer)
    } else if (timeLeft === 0 && !quizCompleted) {
      submitQuiz()
    }
  }, [timeLeft, quizCompleted])

  const generateQuiz = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/tests/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
        },
        body: JSON.stringify({ story_id: storyId })
      })

      const result = await response.json()

      if (response.ok) {
        setQuiz(result)
        setAnswers(new Array(result.questions.length).fill(null))
      } else {
        throw new Error(result.error)
      }
    } catch (error) {
      console.error('Error generating quiz:', error)
      alert('Quiz oluşturulamadı. Lütfen tekrar deneyin.')
      navigate('/favorites')
    } finally {
      setLoading(false)
    }
  }

  const handleAnswerSelect = (answerIndex) => {
    const newAnswers = [...answers]
    newAnswers[currentQuestion] = answerIndex
    setAnswers(newAnswers)
  }

  const nextQuestion = () => {
    if (currentQuestion < quiz.questions.length - 1) {
      setCurrentQuestion(currentQuestion + 1)
    }
  }

  const previousQuestion = () => {
    if (currentQuestion > 0) {
      setCurrentQuestion(currentQuestion - 1)
    }
  }

  const submitQuiz = async () => {
    setSubmitting(true)

    try {
      const response = await fetch(`http://localhost:3001/api/tests/${quiz.id}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
        },
        body: JSON.stringify({
          answers,
          duration_seconds: 300 - timeLeft
        })
      })

      const result = await response.json()

      if (response.ok) {
        setResults(result)
        setQuizCompleted(true)
      } else {
        throw new Error(result.error)
      }
    } catch (error) {
      console.error('Error submitting quiz:', error)
      alert('Quiz gönderilemedi. Lütfen tekrar deneyin.')
    } finally {
      setSubmitting(false)
    }
  }

  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = seconds % 60
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
  }

  if (!user) {
    return null
  }

  if (loading) {
    return <div className="loading">Quiz oluşturuluyor...</div>
  }

  if (quizCompleted && results) {
    return (
      <div className="quiz-container">
        <div className="quiz-results">
          <h1>Quiz Tamamlandı!</h1>
          <div className="score-display">
            <div className="score-circle">
              <span className="score-text">{Math.round(results.score)}%</span>
            </div>
          </div>
          <div className="results-details">
            <p>Doğru Cevaplar: {results.correct_answers} / {results.total_questions}</p>
            <p>Süre: {formatTime(results.duration_seconds)}</p>
          </div>
          <div className="results-actions">
            <button onClick={() => navigate('/favorites')} className="return-button">
              Favorilere Dön
            </button>
            <button onClick={() => navigate('/leaderboard')} className="leaderboard-button">
              Liderlik Tablosunu Gör
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!quiz || !quiz.questions) {
    return <div className="error">Quiz yüklenemedi</div>
  }

  const question = quiz.questions[currentQuestion]
  const answeredQuestions = answers.filter(answer => answer !== null).length

  return (
    <div className="quiz-container">
      <div className="quiz-header">
        <div className="quiz-progress">
          <span>Soru {currentQuestion + 1} / {quiz.questions.length}</span>
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${((currentQuestion + 1) / quiz.questions.length) * 100}%` }}
            />
          </div>
        </div>
        <div className="timer">
          Süre: {formatTime(timeLeft)}
        </div>
      </div>

      <div className="quiz-content">
        <div className="question">
          <h2>{question.question}</h2>
        </div>

        <div className="answers">
          {question.options.map((option, index) => (
            <button
              key={index}
              onClick={() => handleAnswerSelect(index)}
              className={`answer-option ${answers[currentQuestion] === index ? 'selected' : ''}`}
            >
              {String.fromCharCode(65 + index)}. {option}
            </button>
          ))}
        </div>
      </div>

      <div className="quiz-navigation">
        <button
          onClick={previousQuestion}
          disabled={currentQuestion === 0}
          className="nav-button"
        >
          Önceki
        </button>

        <div className="question-indicators">
          {quiz.questions.map((_, index) => (
            <button
              key={index}
              onClick={() => setCurrentQuestion(index)}
              className={`question-indicator ${index === currentQuestion ? 'current' : ''} ${answers[index] !== null ? 'answered' : ''}`}
            >
              {index + 1}
            </button>
          ))}
        </div>

        {currentQuestion < quiz.questions.length - 1 ? (
          <button onClick={nextQuestion} className="nav-button">
            Sonraki
          </button>
        ) : (
          <button
            onClick={submitQuiz}
            disabled={submitting || answeredQuestions < quiz.questions.length}
            className="submit-button"
          >
            {submitting ? 'Gönderiliyor...' : 'Quiz Gönder'}
          </button>
        )}
      </div>
    </div>
  )
}

export default Quiz