import { BrowserRouter as Router, Routes, Route, Link, useLocation, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Dashboard from './pages/Dashboard';
import Appraisals from './pages/Appraisals';
import AppraisalDetail from './pages/AppraisalDetail';
import Clients from './pages/Clients';
import Inspections from './pages/Inspections';
import InspectionForm from './pages/InspectionForm';
import InspectionWizard from './pages/InspectionWizard';
import NewInspectionWizard from './pages/NewInspectionWizard';
import InspectionSummary from './pages/InspectionSummary';
import SignaturePage from './pages/SignaturePage';
import CarrierManagement from './pages/CarrierManagement';
import CalendarManagement from './pages/CalendarManagement';
import EmailInbox from './pages/EmailInbox';
import Settings from './pages/Settings';
import Login from './pages/Login';
import Signup from './pages/Signup';
import InviteAcceptance from './pages/InviteAcceptance';
import EmailNotifications from './components/EmailNotifications';
import './App.css';

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="container">
        <div className="loading">
          <div className="spinner"></div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

function Navigation() {
  const location = useLocation();
  const { isAuthenticated, user, organization, logout } = useAuth();
  const isOwnerOrAdmin = organization?.role === 'owner' || organization?.role === 'admin';
  const [unreadCount, setUnreadCount] = useState(0);
  
  const isActive = (path) => {
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };
  
  const fetchUnreadCount = async () => {
    try {
      const response = await fetch('/api/notifications/unread-count', {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        setUnreadCount(data.count);
      }
    } catch (error) {
      console.error('Error fetching unread count:', error);
    }
  };
  
  useEffect(() => {
    if (isAuthenticated) {
      fetchUnreadCount();
      const interval = setInterval(fetchUnreadCount, 60000);
      
      const handleNotificationRead = () => {
        fetchUnreadCount();
      };
      
      window.addEventListener('notificationRead', handleNotificationRead);
      
      return () => {
        clearInterval(interval);
        window.removeEventListener('notificationRead', handleNotificationRead);
      };
    }
  }, [isAuthenticated]);
  
  const isSignaturePage = location.pathname.startsWith('/sign/');
  const isAuthPage = location.pathname === '/login' || location.pathname === '/signup';
  const isInvitePage = location.pathname.startsWith('/accept-invite/');
  
  if (isSignaturePage || isAuthPage || isInvitePage || !isAuthenticated) {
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
            <Link to="/" className={isActive('/') && location.pathname === '/' ? 'active' : ''} style={{ position: 'relative' }}>
              Dashboard
              {unreadCount > 0 && (
                <span style={{
                  position: 'absolute',
                  top: '-8px',
                  right: '-12px',
                  background: '#ef4444',
                  color: 'white',
                  borderRadius: '10px',
                  padding: '2px 6px',
                  fontSize: '11px',
                  fontWeight: 600,
                  minWidth: '18px',
                  textAlign: 'center'
                }}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>
          </li>
          <li>
            <Link to="/appraisals" className={isActive('/appraisals') ? 'active' : ''}>
              Appraisals
            </Link>
          </li>
          {isOwnerOrAdmin && (
            <li>
              <Link to="/clients" className={isActive('/clients') ? 'active' : ''}>
                Clients
              </Link>
            </li>
          )}
          <li>
            <Link to="/inspections" className={isActive('/inspections') ? 'active' : ''}>
              Inspections
            </Link>
          </li>
          {isOwnerOrAdmin && (
            <li>
              <Link to="/carriers" className={isActive('/carriers') ? 'active' : ''}>
                Carriers
              </Link>
            </li>
          )}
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
          <li>
            <button onClick={logout} className="btn btn-secondary" style={{ padding: '8px 16px', fontSize: '14px' }}>
              Logout
            </button>
          </li>
        </ul>
      </div>
    </nav>
  );
}

function App() {
  return (
    <Router>
      <AuthProvider>
        <div className="app">
          <Navigation />
          <EmailNotifications />
          <main className="main-content">
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/sign/:appraisalId" element={<SignaturePage />} />
              <Route path="/accept-invite/:token" element={<InviteAcceptance />} />
              
              <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/appraisals" element={<ProtectedRoute><Appraisals /></ProtectedRoute>} />
              <Route path="/appraisals/:id" element={<ProtectedRoute><AppraisalDetail /></ProtectedRoute>} />
              <Route path="/clients" element={<ProtectedRoute><Clients /></ProtectedRoute>} />
              <Route path="/inspections" element={<ProtectedRoute><Inspections /></ProtectedRoute>} />
              <Route path="/inspections/:id/form" element={<ProtectedRoute><InspectionForm /></ProtectedRoute>} />
              <Route path="/inspections/:inspectionId/wizard" element={<ProtectedRoute><NewInspectionWizard /></ProtectedRoute>} />
              <Route path="/inspections/:inspectionId/wizard-legacy" element={<ProtectedRoute><InspectionWizard /></ProtectedRoute>} />
              <Route path="/inspections/:inspectionId/summary" element={<ProtectedRoute><InspectionSummary /></ProtectedRoute>} />
              <Route path="/carriers" element={<ProtectedRoute><CarrierManagement /></ProtectedRoute>} />
              <Route path="/calendar" element={<ProtectedRoute><CalendarManagement /></ProtectedRoute>} />
              <Route path="/inbox" element={<ProtectedRoute><EmailInbox /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
            </Routes>
          </main>
        </div>
      </AuthProvider>
    </Router>
  );
}

export default App;
