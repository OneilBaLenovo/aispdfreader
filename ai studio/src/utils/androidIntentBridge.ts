import {
    Capacitor,
    registerPlugin,
    type PluginListenerHandle,
  } from '@capacitor/core';
  
  interface IncomingFile {
    path: string;
    name: string;
    mimeType: string;
    size: number;
  }
  
  interface DocuraIntentPlugin {
    addListener(
      eventName: 'fileOpened',
      callback: (file: IncomingFile) => void
    ): Promise<PluginListenerHandle>;
  
    addListener(
      eventName: 'fileOpenError',
      callback: (error: { message: string }) => void
    ): Promise<PluginListenerHandle>;
  }
  
  const DocuraIntent =
    registerPlugin<DocuraIntentPlugin>('DocuraIntent');
  
  export function subscribeIncomingFiles(
    onFile: (file: File) => Promise<void>,
    onError: (message: string) => void
  ): () => void {
    if (
      !Capacitor.isNativePlatform() ||
      Capacitor.getPlatform() !== 'android'
    ) {
      return () => {};
    }
  
    let disposed = false;
    const listeners: PluginListenerHandle[] = [];
  
    let queue: Promise<void> = Promise.resolve();
  
    const processFile = (info: IncomingFile) => {
      queue = queue
        .then(async () => {
          if (disposed) return;
  
          const url = Capacitor.convertFileSrc(info.path);
          const response = await fetch(url);
  
          if (!response.ok) {
            throw new Error('Unable to read incoming file');
          }
  
          const blob = await response.blob();
  
          const file = new File([blob], info.name, {
            type:
              info.mimeType ||
              blob.type ||
              'application/octet-stream',
            lastModified: Date.now(),
          });
  
          if (!disposed) {
            await onFile(file);
          }
        })
        .catch(() => {
          if (!disposed) {
            onError('Unable to open the shared file');
          }
        });
    };
  
    const addHandle = (handle: PluginListenerHandle) => {
      if (disposed) {
        void handle.remove();
      } else {
        listeners.push(handle);
      }
    };
  
    void DocuraIntent.addListener('fileOpened', processFile)
      .then(addHandle)
      .catch(() => {
        if (!disposed) {
          onError('Unable to connect Android file opening');
        }
      });
  
    void DocuraIntent.addListener('fileOpenError', (error) => {
      if (!disposed) {
        onError(error.message || 'Unable to open file');
      }
    })
      .then(addHandle)
      .catch(() => {});
  
    return () => {
      disposed = true;
  
      for (const listener of listeners) {
        void listener.remove();
      }
    };
  }