/* 编辑器统一导出：
   优先 POST 到本地开发服务器的 /__save，直接写进仓库目录；
   如果当前不是由 start_server 启动（例如 file:// 或其它静态服务器），
   自动退回浏览器下载，保证导出始终可用。 */
(function (global) {
  'use strict';

  const ENDPOINT = '/__save';

  function download(filename, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    if (a.parentNode) a.parentNode.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* opts: { dir, filename, text }
     返回 { ok, path } 表示已写入仓库；
     返回 { ok: false, downloaded: true, filename, error } 表示已退回下载。 */
  async function save(opts) {
    const dir = String((opts && opts.dir) || '').trim();
    const filename = String((opts && opts.filename) || 'export.json').trim();
    const text = String((opts && opts.text) || '');
    let error = '';
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dir: dir, filename: filename, text: text })
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) {
          return { ok: true, path: data.path || (dir + '/' + filename), bytes: data.bytes || 0 };
        }
        error = (data && data.error) || '';
      } else {
        error = res.status === 501 ? '本地服务器未启用保存接口' : ('HTTP ' + res.status);
      }
    } catch (e) {
      error = '未连接本地服务器';
    }
    download(filename, text);
    return { ok: false, downloaded: true, filename: filename, error: error };
  }

  global.EditorSave = {
    endpoint: ENDPOINT,
    save: save,
    download: download
  };
})(window);
