export default function Settings(){
  return(
    <div className='settings'>
      <div className="settings-header">Settings</div>
      <div className="settings-container">
        <div className='settings-text'>Change Username</div>
        <input type="settings-text" />
        <div className='settings-text'>Change Nickname</div>
        <input type="settings-text" />
        <div className='settings-text'>Change Bio</div>
        <input type="settings-text" />
        <div className='settings-text'>Old Password</div>
        <input type="password" />
        <div className='settings-text'>New Password</div>
        <input type="password" />
      </div>
    </div>
  )
}
