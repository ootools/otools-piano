import { getOtoolsApi } from 'otools-plugin-sdk/runtime';
import { saveFile } from 'otools-plugin-sdk/dialog';
export async function saveArtifact(filename: string, data: Uint8Array | string, mime: string): Promise<'saved' | 'cancelled'> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const host = getOtoolsApi();
  if (host && (host.writeHostFile || (host.invoke && host.saveFile))) {
    const extension = filename.split('.').at(-1) ?? '';
    const options = { defaultPath: filename, filters: [{ name: extension.toUpperCase(), extensions: [extension] }] };
    // Embedded panels may expose the host bridge without raw Tauri internals.
    const path = await (host.saveFile ? host.saveFile(options) : saveFile(options));
    if (!path) return 'cancelled';
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 16384) binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
    const request = { path, dataBase64: btoa(binary) };
    // The native command takes one `request`. Some host wrappers flatten it.
    if (host.invoke) await host.invoke('tools_webview_write_file', { request });
    else await host.writeHostFile!(request);
    return 'saved';
  }
  const buffer = new Uint8Array(bytes).buffer;
  const url = URL.createObjectURL(new Blob([buffer], { type: mime }));
  const link = document.createElement('a'); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'saved';
}
