'use strict';
/* =========================================================================
   Dailio · arranque
   Se carga antes que todo lo demás y es lo más simple posible a propósito:
   en el programa, la ventana NO se cierra sola (para poder quedar en la
   bandeja), así que este archivo garantiza que la X siempre funcione,
   aunque el resto de la app todavía no haya cargado o haya fallado.
   ========================================================================= */

window.DAILIO = { ready: false, onClose: null };

if (typeof window.NL_PORT !== 'undefined' && typeof window.Neutralino !== 'undefined') {
  Neutralino.init();
  Neutralino.events.on('windowClose', () => {
    const d = window.DAILIO;
    if (!d.ready || typeof d.onClose !== 'function') { Neutralino.app.exit(); return; }
    Promise.resolve()
      .then(() => d.onClose())
      .catch(() => Neutralino.app.exit());
  });

  // Red de seguridad de las actualizaciones: si justo después de instalar una versión nueva Dailio no
  // termina de arrancar, ofrece volver a la anterior (que quedó guardada en «resources.anterior»).
  setTimeout(async () => {
    if (window.DAILIO.ready) return;
    const fs = Neutralino.filesystem, root = String(window.NL_PATH || '').replace(/[\\/]+$/, '');
    let info;
    try {
      info = JSON.parse(await fs.readFile(root + '/actualizando.json'));
      await fs.getStats(root + '/resources.anterior');
    } catch (e) { return; }   // no venía de una actualización
    if (window.DAILIO.ready) return;
    const args = window.NL_ARGS || [];   // en un perfil de prueba, --volver-si-falla responde que sí solo
    const answer = args.some(a => a.indexOf('--perfil=') === 0) && args.indexOf('--volver-si-falla') >= 0 ? 'YES' : await Neutralino.os.showMessageBox('Dailio',
      'Dailio no terminó de arrancar después de actualizarse a la versión ' + info.hacia + '. ¿Volver a la versión anterior (' + info.desde + ')? Tus datos no se tocan.',
      'YES_NO', 'WARNING');
    if (answer !== 'YES') return;
    try {
      await fs.copy(root + '/resources.anterior', root + '/resources', { recursive: true, overwrite: true });
      await fs.copy(root + '/neutralino.config.anterior.json', root + '/neutralino.config.json', { overwrite: true }).catch(() => {});
      await fs.writeFile(root + '/version-salteada.txt', String(info.hacia));   // para no ofrecer otra vez esa versión
      await fs.remove(root + '/actualizando.json');
      location.reload();
    } catch (e) {
      await Neutralino.os.showMessageBox('Dailio', 'No se pudo volver a la versión anterior. Instalá Dailio de nuevo desde github.com/BenjaGenco/Dailio (tus datos no se pierden).', 'OK', 'ERROR');
    }
  }, 20000);
}
