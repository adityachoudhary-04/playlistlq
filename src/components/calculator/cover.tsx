import { Boxes } from "lucide-react";

const symbols = ["Py", "x = 1", "[a, b]", "for", "ƒ(x)", "np", "2D", "df", "NaN", "Σ", "plt", "Py"];
const colors = ["blue", "mauve", "green", "amber", "blue", "green", "mauve", "blue", "amber", "green", "mauve", "blue"];

export function LessonCover({ index }: { index: number }) {
  return <span aria-hidden="true" className={`lesson-cover cover-${colors[index % colors.length]}`}>
    <span>{symbols[index % symbols.length]}</span></span>;
}

export function CourseCover() {
  return <div className="course-cover" role="img" aria-label="Python for Data Science course artwork">
    <div className="cover-mast"><Boxes size={14} /> PYTHON SERIES</div>
    <div className="slabs" aria-hidden="true"><i/><i/><i/></div>
    <div className="cover-title">Data<br/>Science<span>_</span></div>
  </div>;
}
