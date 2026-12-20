"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { Bike, Car, FileInput, FileSpreadsheet, Loader2, Table2 } from "lucide-react";

import GenericCsvMappingForm from "@/components/GenericCsvMappingForm";
import ImportNextStepCard, { type ImportNextStepCardProps } from "@/components/ImportNextStepCard";
import RestoreCounts from "@/components/RestoreCounts";
import {
  inputClass,
  noticeClass,
  panelClass,
  primaryButtonClass,
  secondaryButtonClass,
  type SettingsBusy,
} from "@/components/settingsUi";
import { GroupedList, ListRow, SegmentedControl, Section } from "@/components/ui";
import { useToast } from "@/components/Toast";
import type { FuelRecord, Vehicle, VehicleType } from "@/lib/types";
import { BACKUP_MAX_TEXT_LENGTH, planRestore, type FuelLensBackup } from "@/lib/backup";
import { distanceModeOf } from "@/lib/fillChain";
import { errorText, type RestoreDataAccess } from "@/lib/restore";
import { useRestoreRunner } from "@/lib/useRestoreRunner";
import { decodeCsvBytes } from "@/lib/importers/csvParse";
import { fuelioToBackup, isFuelioCsv, parseFuelioCsv, type ParsedFuelio } from "@/lib/importers/fuelio";
import {
  FUELLENS_CSV_DEFAULT_VEHICLE_NAME,
  detectFuelLensCsv,
  fuelLensCsvToBackup,
  parseFuelLensCsv,
  type ParsedFuelLensCsv,
} from "@/lib/importers/fuellensCsv";
import {
  GENERIC_CSV_DEFAULT_VEHICLE_NAME,
  genericCsvToBackup,
  guessGenericCsvMapping,
  parseGenericCsv,
  readGenericCsvTable,
  type GenericCsvMapping,
  type GenericCsvTable,
  type ParseGenericCsvResult,
} from "@/lib/importers/genericCsv";

export type { ImportBusy } from "@/components/settingsUi";

export interface ImportPanelProps extends RestoreDataAccess {
  vehicles: Vehicle[];
  /** 車両一覧の読み込み中 */
  loading: boolean;
  /** ログイン中（保存先がクラウド） */
  isSignedIn: boolean;
  /** 閲覧専用（クラウド障害中）。取り込みを無効化する */
  readOnly: boolean;
  /** 車両一覧の読み込みエラー（あれば取り込みを無効化する） */
  vehiclesError: string | null;
  /**
   * 取り込みが終わったとき（成功・失敗とも）に呼ぶ。changed = 書き込みを行った（失敗時は途中まで追加済みの可能性がある）。
   * 設定画面は changed のときデータ概要を読み込み直す
   */
  onDone?: (changed: boolean) => void;
  /**
   * 設定画面で共有する処理中フラグ（BackupPanel と同時に動かさないため）。
   * null 以外なら、どちらかのパネルで処理中
   */
  busy: string | null;
  setBusy: (busy: SettingsBusy | null) => void;
}

type Source =
  | { kind: "fuelio"; parsed: ParsedFuelio }
  | { kind: "fuellens"; parsed: ParsedFuelLensCsv }
  /** Fuelio・FuelLens 以外の CSV。列の割り当てを利用者が選ぶ（割り当てと読み取り結果は ImportPanel の state） */
  | { kind: "generic"; table: GenericCsvTable };

type PendingImport = {
  fileName: string;
  source: Source;
  /** プレビュー用の既存記録（取り込み実行時は最新を取り直す） */
  existing: FuelRecord[];
};

const MAX_VEHICLE_NAME_LENGTH = 50;

/** UTF-8 として読み、壊れていれば Shift_JIS（Excel で保存し直した CSV）として読む（lib/importers/csvParse.ts の decodeCsvBytes） */
async function readCsvText(file: File): Promise<string> {
  let buf: ArrayBuffer;
  try {
    buf = await file.arrayBuffer();
  } catch (e) {
    // 選択後にファイルが移動・削除された等の DOMException（英語のメッセージ）は画面に出さない
    console.error(e);
    throw new Error("ファイルを読み込めませんでした。もう一度選択してください。");
  }
  return decodeCsvBytes(buf);
}

/** 車両名の入力が必要な形式か（Fuelio・汎用 CSV と、車両列の無い履歴画面の CSV） */
function needsVehicleInput(source: Source): boolean {
  return source.kind !== "fuellens" || source.parsed.format === "vehicle";
}

function sourceLabel(source: Source): string {
  if (source.kind === "fuelio") return "Fuelio の CSV";
  if (source.kind === "generic") return "列を選んで取り込む CSV";
  return source.parsed.format === "all" ? "FuelLens の全車両 CSV" : "FuelLens の車両別 CSV";
}

/** 履歴画面の CSV のファイル名（fuellens_<車両名>_YYYY-MM-DD.csv）から車両名を推測する */
function vehicleNameFromFileName(fileName: string): string {
  const m = /^fuellens_(.+)_\d{4}-\d{2}-\d{2}\.csv$/i.exec(fileName);
  const name = m?.[1]?.replace(/_+/g, " ").trim();
  return name && name !== "vehicle" ? name.slice(0, MAX_VEHICLE_NAME_LENGTH) : FUELLENS_CSV_DEFAULT_VEHICLE_NAME;
}

function findVehicleByName(vehicles: readonly Vehicle[], name: string): Vehicle | undefined {
  const trimmed = name.trim();
  return trimmed ? vehicles.find(v => v.name.trim() === trimmed) : undefined;
}

function toBackup(
  source: Exclude<Source, { kind: "generic" }>,
  vehicleName: string,
  vehicleType: VehicleType,
  vehicles: readonly Vehicle[]
): FuelLensBackup {
  if (source.kind === "fuelio") return fuelioToBackup(source.parsed, { vehicleName, vehicleType });
  return fuelLensCsvToBackup(source.parsed, {
    vehicleName,
    vehicleType,
    typeByName: name => findVehicleByName(vehicles, name)?.type,
  });
}

export default function ImportPanel({
  vehicles,
  loading,
  isSignedIn,
  readOnly,
  vehiclesError,
  fetchAllRecords,
  addVehicles,
  addRecords,
  onDone,
  busy,
  setBusy,
}: ImportPanelProps) {
  const { toast, confirm } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [pending, setPending] = useState<PendingImport | null>(null);
  const { run: runRestore, progress } = useRestoreRunner({
    vehicles,
    fetchAllRecords,
    addVehicles,
    addRecords,
    setBusy,
    toast,
    onDone,
  });
  // 取り込み成功（記録を 1 件以上追加）の後に出す「次の給油」の案内。失敗時・0 件のときは null
  const [nextStep, setNextStep] = useState<Omit<ImportNextStepCardProps, "onDismiss" | "readOnly"> | null>(null);
  const [vehicleName, setVehicleName] = useState("");
  const [vehicleType, setVehicleType] = useState<VehicleType>("car");
  // 汎用 CSV の列の割り当て（ファイルを選んだときに列名から推測し、画面で変更できる）
  const [genericMapping, setGenericMapping] = useState<GenericCsvMapping | null>(null);

  const importDisabled = loading || busy !== null || readOnly || !!vehiclesError || vehicles.length === 0;

  const nameTrimmed = vehicleName.trim();
  const nameError =
    pending && needsVehicleInput(pending.source) && (nameTrimmed === "" || nameTrimmed.length > MAX_VEHICLE_NAME_LENGTH)
      ? `車両名は 1〜${MAX_VEHICLE_NAME_LENGTH} 文字にしてください。`
      : null;

  const genericParsed = useMemo<ParseGenericCsvResult | null>(
    () =>
      pending?.source.kind === "generic" && genericMapping ? parseGenericCsv(pending.source.table, genericMapping) : null,
    [pending, genericMapping]
  );

  // 名前と種別が一致する既存の車両（取り込み先になる）
  const matchedVehicle = pending && needsVehicleInput(pending.source) ? findVehicleByName(vehicles, vehicleName) : undefined;
  const willMatchExisting = !!matchedVehicle && matchedVehicle.type === vehicleType;

  // 汎用 CSV: 既存の車両へ追加するときは、距離の列の意味を車両の入力方式に合わせる（違えば取り込ませない）
  const genericKind = pending?.source.kind === "generic" ? genericMapping?.distanceKind : undefined;
  const modeError =
    genericKind && willMatchExisting && matchedVehicle && distanceModeOf(matchedVehicle) !== genericKind
      ? `既存の車両「${matchedVehicle.name}」は${
          distanceModeOf(matchedVehicle) === "odometer" ? "オドメーター" : "トリップ"
        }入力方式です。距離の列の意味を「${
          distanceModeOf(matchedVehicle) === "odometer" ? "積算距離（オドメーター）" : "区間距離（トリップメーター）"
        }」にするか、別の車両名にしてください。`
      : null;

  // 車両名・種別・割り当てを変えるたびにプレビューを計算し直す（planRestore は純粋関数で件数に比例する程度の計算量）
  const preview = useMemo(() => {
    if (!pending || nameError) return null;
    let backup: FuelLensBackup;
    if (pending.source.kind === "generic") {
      if (!genericParsed?.ok || genericParsed.records.length === 0 || modeError) return null;
      backup = genericCsvToBackup(genericParsed, { vehicleName, vehicleType });
    } else {
      backup = toBackup(pending.source, vehicleName, vehicleType, vehicles);
    }
    return { backup, plan: planRestore(backup, vehicles, pending.existing) };
  }, [pending, nameError, genericParsed, modeError, vehicleName, vehicleType, vehicles]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // 同じファイルを続けて選び直せるようにリセットする
    e.target.value = "";
    if (!file || importDisabled) return;

    setPending(null);
    setNextStep(null);
    setGenericMapping(null);
    if (file.size > BACKUP_MAX_TEXT_LENGTH) {
      toast("ファイルが大きすぎます。", { type: "error" });
      return;
    }

    setBusy("import-prepare");
    try {
      const text = await readCsvText(file);
      let source: Source;
      if (isFuelioCsv(text)) {
        const parsed = parseFuelioCsv(text);
        if (!parsed.ok) {
          toast(parsed.error, { type: "error" });
          return;
        }
        source = { kind: "fuelio", parsed };
      } else if (detectFuelLensCsv(text)) {
        const parsed = parseFuelLensCsv(text);
        if (!parsed.ok) {
          toast(parsed.error, { type: "error" });
          return;
        }
        source = { kind: "fuellens", parsed };
      } else {
        // Fuelio・FuelLens 以外は、列の割り当てを選んで取り込む
        const table = readGenericCsvTable(text);
        if (!table.ok) {
          toast(table.error, { type: "error" });
          return;
        }
        source = { kind: "generic", table: { headers: table.headers, rows: table.rows, lineNumbers: table.lineNumbers } };
      }
      if (source.kind !== "generic" && source.parsed.records.length === 0) {
        toast("取り込める記録がありませんでした。", { type: "info" });
        return;
      }

      // 取り込み先の車両名と種別の初期値。同名の既存車両があればその種別に合わせる（そのまま追加先になる）
      let name = "";
      let type: VehicleType = "car";
      if (source.kind === "fuelio") {
        name = source.parsed.vehicleName;
        type = source.parsed.vehicleType;
      } else if (source.kind === "generic") {
        name = GENERIC_CSV_DEFAULT_VEHICLE_NAME;
      } else if (source.parsed.format === "vehicle") {
        name = vehicleNameFromFileName(file.name);
      }
      const match = findVehicleByName(vehicles, name);
      if (match) type = match.type;

      const existing = await fetchAllRecords();
      setVehicleName(name);
      setVehicleType(type);
      setGenericMapping(source.kind === "generic" ? guessGenericCsvMapping(source.table.headers) : null);
      setPending({ fileName: file.name, source, existing });
    } catch (err) {
      console.error(err);
      toast(errorText(err, "CSV ファイルを読み込めませんでした"), { type: "error" });
    } finally {
      setBusy(null);
    }
  };

  const handleNameChange = (value: string) => {
    setVehicleName(value);
    // 既存の車両名を選んだ・入力したら、その車両に追加されるよう種別を合わせる
    const match = findVehicleByName(vehicles, value);
    if (match) setVehicleType(match.type);
  };

  const handleImport = async () => {
    if (!pending || !preview || importDisabled || nameError || modeError) return;
    const { counts } = preview.plan;
    const existingTarget = findVehicleByName(vehicles, vehicleName);
    const appendsToTripVehicle =
      !!existingTarget && existingTarget.type === vehicleType && existingTarget.distance_mode !== "odometer";
    const ok = await confirm(
      `車両 ${counts.vehiclesNew} 台と記録 ${counts.recordsNew} 件を追加します。\n既存の記録は削除・変更されません。`,
      { title: "CSV から取り込み", confirmLabel: "取り込む" }
    );
    if (!ok) return;

    // 成功・失敗とも古い計画は破棄する（失敗時は途中まで追加済みの可能性があるため。
    // もう一度ファイルを選ぶと、追加済みの分は重複としてスキップされ、残りだけが計画される）
    const result = await runRestore({ backup: preview.backup, kind: "import", onSettled: () => setPending(null) });
    if (result && result.recordsAdded > 0) {
      // Fuelio の取り込み先はオドメーター入力方式（既存のトリップ入力方式の車両へ追加する場合を除く）。
      // FuelLens の CSV は方式が分からないので汎用の文言にする
      // 汎用 CSV は距離の列の意味（既存の車両へ追加するときは方式が一致している）
      const odometerMode =
        pending.source.kind === "generic"
          ? genericKind === "odometer"
          : pending.source.kind === "fuelio" && !appendsToTripVehicle;
      setNextStep({ recordsAdded: result.recordsAdded, vehiclesAdded: result.vehiclesAdded, odometerMode });
    }
  };

  const source = pending?.source;
  const counts = preview?.plan.counts;
  const nothingToImport = !!counts && counts.vehiclesNew === 0 && counts.recordsNew === 0;

  const notes: string[] = [];
  if (source?.kind === "fuelio") {
    const { partial, missed, odometerNotIncreasing, skippedInvalid, skippedOtherTank } = source.parsed.stats;
    if (willMatchExisting && matchedVehicle) {
      if (matchedVehicle.distance_mode === "odometer") {
        notes.push("取り込み先の車両はオドメーター入力方式です。区間距離と燃費は保存後に自動計算されます");
      } else {
        notes.push(
          `既存の車両「${matchedVehicle.name}」はトリップ入力方式のため、取り込んだ記録の区間距離と燃費は計算されません。取り込み後に車両の設定でオドメーター入力方式に切り替えると計算されます`
        );
      }
    } else {
      notes.push("取り込み先の車両はオドメーター入力方式になります。区間距離と燃費は保存後に自動計算されます");
    }
    if (source.parsed.tankCount > 1) {
      notes.push(
        `燃料タンクが ${source.parsed.tankCount} つの車両です。1 本目のタンクの記録だけを取り込みます（走行距離には他の燃料で走った分も含まれます）`
      );
    }
    if (skippedOtherTank > 0) notes.push(`2本目のタンクの記録 ${skippedOtherTank} 件は対象外`);
    if (partial > 0) notes.push(`部分給油 ${partial} 件は燃費なし（次の満タン給油でまとめて計算）`);
    if (missed > 0) notes.push(`給油の記録漏れ（Missed）${missed} 件は走行距離・燃費なし`);
    if (odometerNotIncreasing > 0) {
      notes.push(`積算距離が前回以下の記録 ${odometerNotIncreasing} 件は走行距離・燃費なし`);
    }
    if (skippedInvalid > 0) notes.push(`日付・給油量が読めない ${skippedInvalid} 行は読み飛ばし`);
    notes.push("最初の 1 件は走行距離・燃費なし（前回の積算距離が無いため）");
  } else if (source?.kind === "generic") {
    if (genericParsed?.ok) {
      const { partial, emptyDistance } = genericParsed.stats;
      if (partial > 0) notes.push(`部分給油 ${partial} 件は燃費なし（次の満タン給油でまとめて計算）`);
      if (emptyDistance > 0) notes.push(`距離が空の ${emptyDistance} 件は区間距離・燃費なし`);
      if (genericParsed.distanceKind === "odometer") {
        notes.push("最初の 1 件は区間距離・燃費なし（前回の積算距離が無いため）");
      }
      if (genericParsed.skipped.length > 0) notes.push(`読めない ${genericParsed.skipped.length} 行は読み飛ばし`);
    }
  } else if (source?.kind === "fuellens") {
    if (source.parsed.stats.skippedInvalid > 0) {
      notes.push(`日付・給油量が読めない ${source.parsed.stats.skippedInvalid} 行は読み飛ばし`);
    }
    if (source.parsed.format === "all") {
      notes.push("車両の種別は同じ名前の既存車両に合わせ、無ければクルマとして追加します");
    }
  }

  const spinner = <Loader2 className="h-4 w-4 animate-spin text-sub" aria-hidden="true" />;
  const preparing = busy === "import-prepare";
  const openPicker = () => fileInputRef.current?.click();
  const destination = isSignedIn ? "クラウド" : "このブラウザ";

  return (
    <Section title="インポート">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden text-base"
        onChange={handleFileChange}
        aria-label="CSV ファイルを選択"
      />
      <GroupedList>
        {/* どの行も同じファイル選択を開く。CSV の形式は読み込み時に自動判定し、Fuelio・FuelLens 以外は列の割り当てへ進む */}
        <ListRow
          leading={<FileSpreadsheet className="h-5 w-5 text-accent" aria-hidden="true" />}
          title="Fuelio の CSV を選ぶ"
          subtitle={`Fuelio で書き出した CSV を${destination}のデータへ追加します`}
          wrapSubtitle
          trailing={preparing ? spinner : undefined}
          showChevron={!preparing}
          onClick={openPicker}
          disabled={importDisabled}
        />
        <ListRow
          leading={<FileInput className="h-5 w-5 text-money" aria-hidden="true" />}
          title="FuelLens の CSV を選ぶ"
          subtitle="全車両・車両別のどちらも読み込めます"
          wrapSubtitle
          trailing={preparing ? spinner : undefined}
          showChevron={!preparing}
          onClick={openPicker}
          disabled={importDisabled}
        />
        <ListRow
          leading={<Table2 className="h-5 w-5 text-accent" aria-hidden="true" />}
          title="ほかの CSV（エクセルなど）を選ぶ"
          subtitle="自作の表や他のアプリの CSV も、列を選んで取り込めます"
          wrapSubtitle
          trailing={preparing ? spinner : undefined}
          showChevron={!preparing}
          onClick={openPicker}
          disabled={importDisabled}
        />

        {pending && source && (
          <div className={panelClass}>
            <p className="mb-3 break-all text-xs text-sub">
              {pending.fileName}（{sourceLabel(source)}・
              {source.kind === "generic" ? `データ ${source.table.rows.length} 行` : `記録 ${source.parsed.records.length} 件`}
              {source.kind === "fuellens" && source.parsed.format === "all"
                ? `・車両 ${source.parsed.vehicleNames.length} 台`
                : ""}
              ）
            </p>

            {source.kind === "generic" && genericMapping && genericParsed && (
              <GenericCsvMappingForm
                table={source.table}
                mapping={genericMapping}
                onChange={setGenericMapping}
                parsed={genericParsed}
                disabled={busy !== null}
              />
            )}

            {needsVehicleInput(source) ? (
              <div className="mb-4">
                <label htmlFor="import-vehicle-name" className="mb-1.5 block text-xs text-sub">
                  取り込み先の車両{source.kind === "fuelio" ? "（Fuelio の車両名から推定）" : ""}
                </label>
                <div className="flex flex-col gap-2">
                  <input
                    id="import-vehicle-name"
                    type="text"
                    list="import-vehicle-names"
                    value={vehicleName}
                    onChange={e => handleNameChange(e.target.value)}
                    maxLength={MAX_VEHICLE_NAME_LENGTH}
                    disabled={busy !== null}
                    aria-invalid={!!nameError || !!modeError}
                    aria-describedby="import-vehicle-hint"
                    className={inputClass}
                  />
                  <datalist id="import-vehicle-names">
                    {vehicles.map(v => (
                      <option key={v.id} value={v.name} />
                    ))}
                  </datalist>
                  <SegmentedControl
                    aria-label="車両タイプ"
                    value={vehicleType}
                    onChange={setVehicleType}
                    disabled={busy !== null}
                    options={[
                      {
                        value: "car",
                        label: (
                          <span className="flex items-center justify-center gap-1.5">
                            <Car className="h-4 w-4" aria-hidden="true" />
                            自動車
                          </span>
                        ),
                      },
                      {
                        value: "bike",
                        label: (
                          <span className="flex items-center justify-center gap-1.5">
                            <Bike className="h-4 w-4" aria-hidden="true" />
                            バイク
                          </span>
                        ),
                      },
                    ]}
                  />
                </div>
                <p
                  id="import-vehicle-hint"
                  role={modeError ? "alert" : undefined}
                  className={`mt-1.5 text-[11px] ${nameError || modeError ? "text-red-400" : "text-sub"}`}
                >
                  {nameError ??
                    modeError ??
                    (willMatchExisting
                      ? `既存の車両「${matchedVehicle?.name}」に追加します。`
                      : "名前と種別が一致する既存の車両があればそこへ追加し、無ければ新しい車両を作ります。")}
                </p>
              </div>
            ) : (
              source.kind === "fuellens" && (
                <p className="mb-3 break-words text-xs text-ink">車両: {source.parsed.vehicleNames.join("、")}</p>
              )
            )}

            <RestoreCounts counts={counts} notes={notes} />

            {nothingToImport && <p className="mt-3 text-xs text-sub">追加される車両・記録はありません。</p>}

            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleImport}
                disabled={importDisabled || !preview || nothingToImport}
                className={primaryButtonClass}
              >
                {busy === "import" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                取り込む
              </button>
              <button
                type="button"
                onClick={() => setPending(null)}
                disabled={busy !== null}
                className={secondaryButtonClass}
              >
                キャンセル
              </button>
            </div>
          </div>
        )}
      </GroupedList>
      <p className={noticeClass}>取り込みは追記のみで既存の記録は削除しません。同じ記録はスキップします。</p>
      {nextStep && <ImportNextStepCard {...nextStep} readOnly={readOnly} onDismiss={() => setNextStep(null)} />}
      {readOnly && (
        <p role="status" className="px-4 text-[11px] text-warn">
          閲覧専用（クラウド接続待ち）のため取り込めません
        </p>
      )}
      {progress && (
        <p role="status" aria-live="polite" className="flex items-center gap-2 px-4 text-xs text-ink">
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          {progress}
        </p>
      )}
    </Section>
  );
}
