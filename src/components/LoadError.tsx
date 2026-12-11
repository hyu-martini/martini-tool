interface Props {
  title: string; // 예: "명부를 불러오지 못했습니다"
  message: string; // 오류 내용
  onRetry: () => void;
}

// 목록이나 화면을 불러오지 못했을 때 그 자리에 보여주는 안내. 무엇이 안 됐는지와 이유를 알리고 다시 시도하게 한다.
export default function LoadError({ title, message, onRetry }: Props) {
  return (
    <div className="empty" role="alert">
      <strong>{title}</strong>
      <p>{message}</p>
      <button type="button" className="button small" onClick={onRetry}>다시 시도</button>
    </div>
  );
}
