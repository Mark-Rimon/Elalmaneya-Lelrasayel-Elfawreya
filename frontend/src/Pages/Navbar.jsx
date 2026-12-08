import { Link } from 'react-router-dom'
export default function Navbar(){
  return(
    <>
    <nav className='navbar'>
    <Link to="/"><button>Home</button></Link>
    <Link to="/Settings"> <button>Settings</button></Link>
    <Link to="/Login"><button>Login </button></Link>
    </nav>
    </>
  )
}