// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/job-detail-image.tsx (설명 주석 없음)
import Image from "@/screens/operator/shims/next-image";

// 치수 메타데이터가 생기기 전 저장된 상세 이미지의 기존 공개 렌더링 규격이다. 신규 미디어는
// 업로드 때 저장한 실제 치수를 쓰고, null인 구버전 행만 이 호환값을 사용한다.
const LEGACY_DETAIL_IMAGE_WIDTH = 1200;
const LEGACY_DETAIL_IMAGE_HEIGHT = 1600;

export function JobDetailImage({
  alt,
  height,
  src,
  width,
}: {
  alt: string;
  height?: null | number;
  src: string;
  width?: null | number;
}) {
  // 라운드·테두리는 감싸는 그룹 컨테이너가 갖는다. 조각 그룹은 여러 장을 간격 0으로 이어
  // 그려야 해서(block으로 이미지 사이 여백 제거) 각 이미지에 테두리를 두지 않는다.
  return (
    <Image
      alt={alt}
      className="block h-auto w-full"
      height={height ?? LEGACY_DETAIL_IMAGE_HEIGHT}
      src={src}
      unoptimized
      width={width ?? LEGACY_DETAIL_IMAGE_WIDTH}
    />
  );
}
