import { HashRouter as Router,Routes,Route } from 'react-router-dom';
import Login from './Pages/Login.jsx'
import Home from './Pages/Home.jsx'
import Settings  from './Pages/Settings.jsx';
import Layout from './Pages/Layout.jsx';
export default function App() {
 return(
  <Router>
    <Routes>
      <Route element ={<Layout/>}>
        <Route path= '/' element = {<Home/>}/>
        <Route path= '/settings' element = {<Settings/>}/>
        <Route path= '/login' element = {<Login/>}/>
      </Route>
    </Routes>
  </Router>
  
 );
}

