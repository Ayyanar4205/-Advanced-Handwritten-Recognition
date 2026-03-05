import jsPDF from 'jspdf';
import PptxGenJS from 'pptxgenjs';

export const downloadAsTxt = (text: string, filename: string = 'extracted-text.txt') => {
  const element = document.createElement('a');
  const file = new Blob([text], { type: 'text/plain' });
  element.href = URL.createObjectURL(file);
  element.download = filename;
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);
};

export const downloadAsPdf = (text: string, filename: string = 'extracted-text.pdf') => {
  const doc = new jsPDF();
  const splitText = doc.splitTextToSize(text, 180);
  doc.text(splitText, 10, 10);
  doc.save(filename);
};

export const downloadAsPpt = (text: string, filename: string = 'extracted-text.pptx') => {
  const pptx = new PptxGenJS();
  const slide = pptx.addSlide();
  
  slide.addText(text, {
    x: 0.5,
    y: 0.5,
    w: '90%',
    h: '90%',
    fontSize: 14,
    color: '363636',
    align: 'left',
    valign: 'top'
  });
  
  pptx.writeFile({ fileName: filename });
};
