import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import Appraisals from './pages/Appraisals';
import AppraisalDetail from './pages/AppraisalDetail';
import Clients from './pages/Clients';
import Inspections from './pages/Inspections';
import InspectionForm from './pages/InspectionForm';
import './App.css';

function Navigation() {
  const location = useLocation();
  
  const isActive = (path) => {
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };
  
  return (
    <nav className="navbar">
      <div className="container">
        <div className="nav-brand">
          <h1>Appraisal CRM</h1>
          <span className="nav-subtitle">Texas Appraisal Process Automation</span>
        </div>
        <ul className="nav-menu">
          <li>
            <Link to="/" className={isActive('/') && location.pathname === '/' ? 'active' : ''}>
              Dashboard
            </Link>
          </li>
          <li>
            <Link to="/appraisals" className={isActive('/appraisals') ? 'active' : ''}>
              Appraisals
            </Link>
          </li>
          <li>
            <Link to="/clients" className={isActive('/clients') ? 'active' : ''}>
              Clients
            </Link>
          </li>
          <li>
            <Link to="/inspections" className={isActive('/inspections') ? 'active' : ''}>
              Inspections
            </Link>
          </li>
        </ul>
      </div>
    </nav>
  );
}

function App() {
  return (
    <Router>
      <div className="app">
        <Navigation />
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/appraisals" element={<Appraisals />} />
            <Route path="/appraisals/:id" element={<AppraisalDetail />} />
            <Route path="/clients" element={<Clients />} />
            <Route path="/inspections" element={<Inspections />} />
            <Route path="/inspections/:id/form" element={<InspectionForm />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
