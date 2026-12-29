/** A painted row of houses that stands on the ground line of a page. */
export function Street({ height = 132 }: { height?: number }) {
  return (
    <svg className="street" viewBox="0 0 720 132" height={height} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path d="M0 132V70l44-34 44 34v62z" fill="#fff" /><path d="M-6 74 44 34l50 40z" fill="#cf3a25" />
      <path d="M100 132V44h96v88z" fill="#ffe08a" /><path d="M94 52V28h14V14h16v14h78v24z" fill="#1746a8" />
      <path d="M208 132V72h110v60z" fill="#ffd2c4" /><path d="M202 78V54l30-18v18l30-18v18l30-18v18l32-18v42z" fill="#7a3fa0" />
      <path d="M330 132V52h70v80z" fill="#f7dcea" /><path d="m322 58 16-28h54l16 28z" fill="#0d6c7d" />
      <path d="M412 132V80h104v52z" fill="#d9ecc6" /><path d="m404 86 14-20 46-20 46 20 14 20z" fill="#85500f" />
      <path d="M528 132V46h84v86z" fill="#fff3c9" /><path d="M520 54V42h16V30h16V18h36v12h16v12h16v12z" fill="#b82a72" />
      <path d="M624 132V66l50-38 50 38v66z" fill="#fff" /><path d="m616 72 58-44 58 44z" fill="#1746a8" />
      <path d="M32 132v-28h20v28zM18 80h16v14H18zm36 0h16v14H54zM116 66h16v18h-16zm26 0h16v18h-16zm26 0h16v18h-16zM138 132v-30h22v30zM224 92h22v16h-22zm34 0h22v16h-22zM290 132v-34h18v34zM346 70h14v18h-14zm24 0h14v18h-14zM356 132v-28h18v28zM428 98h20v16h-20zM478 132v-30h22v30zM544 64h14v18h-14zm36 0h14v18h-14zM560 132v-32h20v32zM662 132v-30h22v30zM652 78h16v14h-16zm28 0h16v14h-16z" fill="#1d2b4f" />
    </svg>
  );
}
