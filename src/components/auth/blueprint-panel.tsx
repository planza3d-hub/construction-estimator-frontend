import Image from "next/image";
import s from "./blueprint-panel.module.css";

export function BlueprintPanel() {
  return (
    <div className={s.panel}>
      <div className={s.objects}>
        <Image src="/brand/mockup/notebook.png" alt="" width={1194} height={1005} sizes="42vw" />
        <Image src="/brand/mockup/pencil.png" alt="" width={62} height={869} sizes="4vw" />
      </div>
      <p>From drawing to keys.</p>
    </div>
  );
}
