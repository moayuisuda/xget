/** 仅给 HandRef 发布目录中固定提交的静态文件设置浏览器所需的类型。 */
const assetTypes = new Map([
  ['js', 'text/javascript; charset=utf-8'],
  ['woff2', 'font/woff2'],
  ['glb', 'model/gltf-binary'],
  ['jpg', 'image/jpeg'],
  ['png', 'image/png']
]);

/**
 * Select a browser MIME type only for pinned HandRef build artifacts.
 * @param {URL} url
 * @param {Response} response
 * @returns {string | undefined} MIME type, or undefined to retain proxy defaults.
 */
export function handRefAssetType(url, response) {
  if (response.status !== 200 || url.search) return;
  const path = url.pathname.match(
    /^\/gh\/moayuisuda\/handref-assets\/raw\/[a-f0-9]{40}\/site\/(assets\/[\w-]+|models\/[\w-]+|[\w-]+)\.(\w+)$/
  );
  if (!path) return;

  // GitHub raw 常把脚本作为纯文本返回。不能把上游错误页当作代码执行。
  const [, name, extension] = path;
  if (extension === 'js' && !/^assets\/(three|mediapipe)-[\w-]+$/.test(name)) return;
  const type = assetTypes.get(extension);
  const upstream = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (
    upstream === 'text/plain' ||
    upstream === 'application/octet-stream' ||
    upstream === type?.split(';')[0] ||
    (extension === 'js' && upstream === 'application/javascript')
  ) {
    return type;
  }
}
