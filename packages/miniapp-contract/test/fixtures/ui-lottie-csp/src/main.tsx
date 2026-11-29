import { createRoot } from 'react-dom/client';
import { SDSProvider, Toast } from '@skkuverse/ui';

// `dot.json` carries an expression on its opacity, which a player with the expressions engine evaluates with `eval`.
createRoot(document.getElementById('root')!).render(
  <SDSProvider>
    <Toast message="saved" lottie="/dot.json" duration={600_000} />
  </SDSProvider>,
);
