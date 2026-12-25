import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import MainApp from './MainApp.jsx';
import { queryClient } from './shared/data/queryClient.js';
import { useToast } from './context/ToastContext.jsx';
import {
  clearAuthToken,
  cloneDemoData,
  fetchCurrentUser,
  loginGoogle,
  setAuthToken,
} from './utils/api.js';

const LoginModal = lazy(() => import('./components/LoginModal.jsx'));

const DEMO_USER = {
  id: 'demo',
  email: 'demo@stockmanager.app',
  name: 'Tài khoản Demo',
  isDemo: true,
};

export default function App({ hasGoogleClientId = false }) {
  const { showToast } = useToast();
  const [currentUser, setCurrentUser] = useState(DEMO_USER);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isCloning, setIsCloning] = useState(false);

  const isAuthError = useCallback((err) => {
    return Boolean(
      err?.status === 401 ||
      err?.isAuth ||
      (typeof err?.message === 'string' && (
        err.message.includes('hết hạn') ||
        err.message.includes('không hợp lệ') ||
        err.message.includes('Phiên đăng nhập') ||
        err.message.includes('401')
      ))
    );
  }, []);

  useEffect(() => {
    let lastToast = 0;
    const handleGlobalAuthExpired = (e) => {
      setIsLoginModalOpen(true);
      const now = Date.now();
      if (now - lastToast > 4000) {
        lastToast = now;
        showToast(e.detail?.message || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'warning');
      }
    };
    window.addEventListener('auth:expired', handleGlobalAuthExpired);
    return () => window.removeEventListener('auth:expired', handleGlobalAuthExpired);
  }, [showToast]);

  const checkAuth = useCallback(async () => {
    try {
      const res = await fetchCurrentUser();
      if (res?.user) {
        setCurrentUser(res.user);
      }
    } catch (err) {
      if (isAuthError(err)) {
        setIsLoginModalOpen(true);
      }
    }
  }, [isAuthError]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const refreshAllQueries = () => {
    queryClient.invalidateQueries();
  };

  async function handleLoginSuccess(token) {
    setAuthToken(token);
    try {
      let userObj;
      if (token.startsWith('test-')) {
        userObj = {
          id: token,
          email: `${token}@test.local`,
          name: `Tài khoản Test (${token})`,
          isDemo: false,
        };
      } else {
        const res = await loginGoogle(token);
        userObj = res.user;
      }
      setCurrentUser(userObj);
      showToast(`Đăng nhập thành công! Chào mừng ${userObj.name}`, 'success');
      refreshAllQueries();
    } catch (err) {
      showToast('Đăng nhập thất bại: ' + err.message, 'error');
    }
  }

  function handleSwitchToDemo() {
    setAuthToken('demo');
    setCurrentUser(DEMO_USER);
    showToast('Đã chuyển sang Chế độ Demo', 'info');
    refreshAllQueries();
  }

  function handleLogout() {
    clearAuthToken();
    setCurrentUser(DEMO_USER);
    showToast('Đã đăng xuất. Bạn đang ở Tài khoản Demo.', 'info');
    refreshAllQueries();
  }

  async function handleCloneDemo() {
    if (currentUser?.isDemo) return;
    const confirmed = window.confirm(
      'Bạn có muốn sao chép toàn bộ danh mục mẫu từ tài khoản Demo vào tài khoản của bạn không?'
    );
    if (!confirmed) return;

    setIsCloning(true);
    try {
      await cloneDemoData();
      showToast('Đã sao chép danh mục mẫu sang tài khoản của bạn thành công!', 'success');
      refreshAllQueries();
    } catch (err) {
      showToast('Sao chép thất bại: ' + err.message, 'error');
    } finally {
      setIsCloning(false);
    }
  }

  return (
    <>
      <MainApp
        currentUser={currentUser}
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onSwitchToDemo={handleSwitchToDemo}
        onLogout={handleLogout}
        onCloneDemo={handleCloneDemo}
        isCloning={isCloning}
      />

      {isLoginModalOpen && (
        <Suspense fallback={null}>
          <LoginModal
            isOpen={isLoginModalOpen}
            onClose={() => setIsLoginModalOpen(false)}
            currentUser={currentUser}
            onLoginSuccess={handleLoginSuccess}
            onSwitchToDemo={handleSwitchToDemo}
            hasGoogleClientId={hasGoogleClientId}
          />
        </Suspense>
      )}
    </>
  );
}
