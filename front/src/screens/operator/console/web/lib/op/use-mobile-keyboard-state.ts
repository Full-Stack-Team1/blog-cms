// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/lib/op/use-mobile-keyboard-state.ts (설명 주석 없음)
import { useEffect, useState } from "react";

const KEYBOARD_HEIGHT_THRESHOLD_PX = 120;

interface MobileKeyboardState {
  isKeyboardOpen: boolean;
  visualViewportHeight: number | null;
}

export const getMobileKeyboardState = ({
  innerHeight,
  viewportHeight,
}: {
  innerHeight: number;
  viewportHeight: number;
}): MobileKeyboardState => ({
  isKeyboardOpen: innerHeight - viewportHeight > KEYBOARD_HEIGHT_THRESHOLD_PX,
  visualViewportHeight: viewportHeight,
});

/** VisualViewport 기준으로 모바일 키보드 노출과 실제 가용 높이를 추적한다. */
export const useMobileKeyboardState = (): MobileKeyboardState => {
  const [state, setState] = useState<MobileKeyboardState>({
    isKeyboardOpen: false,
    visualViewportHeight: null,
  });

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) {
      return;
    }

    const update = () => {
      setState(
        getMobileKeyboardState({
          innerHeight: window.innerHeight,
          viewportHeight: viewport.height,
        })
      );
    };

    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);

    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  return state;
};
