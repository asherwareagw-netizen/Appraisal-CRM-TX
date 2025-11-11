import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import Appraisals from './pages/Appraisals';
import AppraisalDetail from './pages/AppraisalDetail';
import Clients from './pages/Clients';
import Inspections from './pages/Inspections';
import InspectionForm from './pages/InspectionForm';
import SignaturePage from './pages/SignaturePage';
import CarrierManagement from './pages/CarrierManagement';
import CalendarManagement from './pages/CalendarManagement';
import EmailInbox from './pages/EmailInbox';
import Settings from './pages/Settings';
import EmailNotifications from './components/EmailNotifications';
import './App.css';

function Navigation() {
  const location = useLocation();
  
  const isActive = (path) => {
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };
  
  const isSignaturePage = location.pathname.startsWith('/sign/');
  
  if (isSignaturePage) {
    return null;
  }
  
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
          <li>
            <Link to="/carriers" className={isActive('/carriers') ? 'active' : ''}>
              Carriers
            </Link>
          </li>
          <li>
            <Link to="/calendar" className={isActive('/calendar') ? 'active' : ''}>
              Calendar
            </Link>
          </li>
          <li>
            <Link to="/inbox" className={isActive('/inbox') ? 'active' : ''}>
              Inbox
            </Link>
          </li>
          <li>
            <Link to="/settings" className={isActive('/settings') ? 'active' : ''}>
              Settings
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
        <EmailNotifications />
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/appraisals" element={<Appraisals />} />
            <Route path="/appraisals/:id" element={<AppraisalDetail />} />
            <Route path="/clients" element={<Clients />} />
            <Route path="/inspections" element={<Inspections />} />
            <Route path="/inspections/:id/form" element={<InspectionForm />} />
            <Route path="/carriers" element={<CarrierManagement />} />
            <Route path="/calendar" element={<CalendarManagement />} />
            <Route path="/inbox" element={<EmailInbox />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/sign/:appraisalId" element={<SignaturePage />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
