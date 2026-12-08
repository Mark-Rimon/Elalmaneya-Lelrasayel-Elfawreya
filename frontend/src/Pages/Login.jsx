import username from '../assets/username.png'
import password from '../assets/password.png'
export default function Login(){
  return(
    <div className='login'>




      <div className='login-container'>
        <div className='login-header'>
          <div className='login-text'>login</div>
          <div className='underline'></div>
        </div>
        <div className='login-inputs'>
          <div className='login-input'>
            <img src={username} alt="" />
            <input type="login-text" />
          </div>
          <div className='login-input'>
            <img src={password} alt="" />
            <input type="password" />
          </div>
        </div>
        <div className="login-submit-container">
          <div className="login-submit">login</div>
          <div className="login-submit">sign up</div>
        </div>
      </div>

    </div>
  )
}