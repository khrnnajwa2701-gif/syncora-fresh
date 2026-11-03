import { app } from './app.js';
import { settings } from './config/settings.js';

app.listen(settings.port, (error) => {
  if (error) {
    console.error('Server gagal menyala:', error.message);
    process.exit(1);
  }

  console.log(`${settings.appName} backend berjalan di http://localhost:${settings.port}`);
});
