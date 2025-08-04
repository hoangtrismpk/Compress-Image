import React, { useState, useCallback, useRef, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import imageCompression from 'browser-image-compression';
import type { Options } from 'browser-image-compression';

type OutputFormat = 'auto' | 'jpeg' | 'png' | 'webp';

// State types
interface ProcessedFile {
  id: string;
  originalFile: File;
  status: 'queue' | 'compressing' | 'completed' | 'error';
  originalSize: number;
  compressedSize?: number;
  reduction?: number;
  compressedDataUrl?: string;
  compressedName?: string;
  errorMessage?: string;
}

const formatBytes = (bytes: number, decimals = 2) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

const App: React.FC = () => {
  const [files, setFiles] = useState<ProcessedFile[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [quality, setQuality] = useState(80); // Default quality 80/100
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('auto');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setFiles([]);
    setIsProcessing(false);
    if (fileInputRef.current) {
        fileInputRef.current.value = "";
    }
  };

  const handleFileSelect = (selectedFiles: FileList | null) => {
    if (!selectedFiles || selectedFiles.length === 0) return;
    
    const newFiles: ProcessedFile[] = Array.from(selectedFiles)
        .filter(file => file.type.startsWith('image/'))
        .map(file => ({
            id: `${file.name}-${file.lastModified}-${file.size}`,
            originalFile: file,
            status: 'queue',
            originalSize: file.size,
        }));
        
    setFiles(prevFiles => {
      const existingIds = new Set(prevFiles.map(f => f.id));
      const uniqueNewFiles = newFiles.filter(f => !existingIds.has(f.id));
      return [...prevFiles, ...uniqueNewFiles];
    });
  };
  
  useEffect(() => {
    const processImage = async (fileToProcess: ProcessedFile) => {
        setFiles(currentFiles => currentFiles.map(f => 
            f.id === fileToProcess.id ? { ...f, status: 'compressing' } : f
        ));
        
        try {
            const options: Options = {
              maxSizeMB: 1,
              maxWidthOrHeight: 1920,
              useWebWorker: true,
              initialQuality: quality / 100,
            };
            
            if (outputFormat !== 'auto') {
              options.fileType = `image/${outputFormat}`;
            }

            const compressedFile = await imageCompression(fileToProcess.originalFile, options);
            
            if (compressedFile.size >= fileToProcess.originalSize) {
                setFiles(currentFiles => currentFiles.map(f => 
                    f.id === fileToProcess.id 
                    ? { 
                        ...f, 
                        status: 'completed',
                        compressedSize: fileToProcess.originalSize,
                        reduction: 0,
                      } 
                    : f
                ));
            } else {
                const compressedDataUrl = await imageCompression.getDataUrlFromFile(compressedFile);
                const reduction = ((fileToProcess.originalSize - compressedFile.size) / fileToProcess.originalSize) * 100;
                
                const originalName = fileToProcess.originalFile.name.split('.').slice(0, -1).join('.');
                
                let compressedExtension: string;
                if (outputFormat !== 'auto') {
                  compressedExtension = outputFormat;
                } else {
                  compressedExtension = compressedFile.type.split('/')[1] || 'jpg';
                }

                const compressedName = `${originalName}.${compressedExtension}`;

                setFiles(currentFiles => currentFiles.map(f => 
                    f.id === fileToProcess.id 
                    ? { 
                        ...f, 
                        status: 'completed',
                        compressedSize: compressedFile.size,
                        reduction,
                        compressedDataUrl,
                        compressedName: compressedName,
                      } 
                    : f
                ));
            }
        } catch (err) {
            console.error(`Error processing ${fileToProcess.originalFile.name}:`, err);
            const errorMessage = err instanceof Error ? err.message : "Nén thất bại";
            setFiles(currentFiles => currentFiles.map(f => 
                f.id === fileToProcess.id 
                ? { ...f, status: 'error', errorMessage: errorMessage } 
                : f
            ));
        }
    };

    const processQueue = async () => {
        const fileToProcess = files.find(f => f.status === 'queue');

        if (!fileToProcess) {
            if (!files.some(f => f.status === 'compressing')) {
                setIsProcessing(false);
            }
            return;
        }

        if (!isProcessing) {
             setIsProcessing(true);
        }
        
        await processImage(fileToProcess);
    };
    
    processQueue();
  }, [files, quality, outputFormat, isProcessing]);


  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };
  
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelect(e.dataTransfer.files);
    }
  };
  
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className="container">
      <header className="header">
        <h1>Trình nén ảnh hàng loạt</h1>
        <p>Tải lên nhiều ảnh để nén và chuyển đổi định dạng ngay trên trình duyệt.</p>
      </header>

      <div className="settings-container">
        <h3>Tùy chọn nén</h3>
        <div className="settings-grid">
            <div className="slider-group">
                <label htmlFor="quality-slider">Chất lượng: {quality}</label>
                <input
                    type="range"
                    id="quality-slider"
                    min="10"
                    max="100"
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    disabled={isProcessing}
                />
                <p className="slider-description">Giá trị thấp hơn = kích thước nhỏ hơn.</p>
            </div>
            <div className="format-group">
                <label htmlFor="format-select">Định dạng đầu ra</label>
                <select 
                    id="format-select"
                    value={outputFormat}
                    onChange={(e) => setOutputFormat(e.target.value as OutputFormat)}
                    disabled={isProcessing}
                >
                    <option value="auto">Tự động (Giữ nguyên)</option>
                    <option value="jpeg">JPEG</option>
                    <option value="png">PNG</option>
                    <option value="webp">WEBP</option>
                </select>
                <p className="format-description">Chọn định dạng tệp sau khi nén.</p>
            </div>
        </div>
      </div>
      
      <div 
        className="upload-area"
        onClick={handleUploadClick}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
      >
        <div className="upload-icon">📤</div>
        <h2>Kéo và thả hoặc nhấp để tải lên</h2>
        <p>Bạn có thể chọn nhiều tệp. Hỗ trợ PNG, JPG, WEBP.</p>
      </div>
      
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => handleFileSelect(e.target.files)}
        accept="image/png, image/jpeg, image/webp"
        style={{ display: 'none' }}
        multiple
      />
      
      {files.length > 0 && (
        <div className="file-list-container">
          <div className="file-list-header">
            <h3>Tệp đang xử lý</h3>
            <button onClick={resetState} className="clear-button" disabled={isProcessing}>
              Xóa tất cả
            </button>
          </div>
          <div className="file-list">
            {files.map(file => <FileItem key={file.id} file={file} />)}
          </div>
        </div>
      )}
    </div>
  );
};

const FileItem: React.FC<{ file: ProcessedFile }> = ({ file }) => {
    return (
        <div className="file-item">
            <div className="file-details">
                <span className="file-name" title={file.originalFile.name}>{file.originalFile.name}</span>
                <span className="file-size">{formatBytes(file.originalSize)}</span>
            </div>
            <div className="file-status">
                {file.status === 'compressing' && (
                    <>
                        <span className="status-text">Đang xử lý...</span>
                        <div className="loading-spinner"></div>
                    </>
                )}
                {file.status === 'completed' && (
                    <>
                        {file.reduction && file.reduction > 0 && file.compressedDataUrl ? (
                            <>
                                <div className="compression-details">
                                    <span className="new-size">{formatBytes(file.compressedSize ?? 0)}</span>
                                    <span className="reduction-badge">Giảm {file.reduction.toFixed(1)}%</span>
                                </div>
                                <a 
                                    href={file.compressedDataUrl} 
                                    download={file.compressedName}
                                    className="download-button"
                                >
                                    Tải xuống
                                </a>
                            </>
                        ) : (
                            <span className="status-text">Đã tối ưu</span>
                        )}
                    </>
                )}
                {file.status === 'error' && <span className="error-text" title={file.errorMessage}>{file.errorMessage}</span>}
                {file.status === 'queue' && <span className="status-text">Đang chờ...</span>}
            </div>
        </div>
    );
};

const container = document.getElementById('root');
const root = createRoot(container!);
root.render(<App />);