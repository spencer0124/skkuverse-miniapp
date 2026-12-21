import { createRoot } from 'react-dom/client';
import { SDSProvider, Toast } from '@skkuverse/ui';

createRoot(document.getElementById('root')!).render(
  <SDSProvider>
    <Toast message="saved" lottie="/dot.json" duration={600_000} />
  </SDSProvider>,
);
