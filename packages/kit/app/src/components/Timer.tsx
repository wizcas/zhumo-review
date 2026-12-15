import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw } from "react-feather";
import {
  MAX_MINUTES,
  MIN_MINUTES,
  clearCustomMinutes,
  readCustomMinutes,
  writeCustomMinutes,
} from "../lib/timer";

function format(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function initialTimer(questionId: string, defaultMinutes: number) {
  const customMinutes = readCustomMinutes(questionId);
  return {
    minutes: customMinutes ?? defaultMinutes,
    custom: customMinutes !== null,
  };
}

export function Timer({
  questionId,
  defaultMinutes,
}: {
  questionId: string;
  defaultMinutes: number;
}) {
  const [initial] = useState(() => initialTimer(questionId, defaultMinutes));
  const [minutes, setMinutes] = useState(initial.minutes);
  const [total, setTotal] = useState(initial.minutes * 60);
  const [remain, setRemain] = useState(initial.minutes * 60);
  const [running, setRunning] = useState(false);
  const [custom, setCustom] = useState(initial.custom);

  useEffect(() => {
    const customMinutes = readCustomMinutes(questionId);
    const next = customMinutes ?? defaultMinutes;
    setRunning(false);
    setMinutes(next);
    setTotal(next * 60);
    setRemain(next * 60);
    setCustom(customMinutes !== null);
  }, [questionId, defaultMinutes]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemain((value) => {
        if (value <= 1) {
          window.clearInterval(id);
          setRunning(false);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const reset = () => {
    setRunning(false);
    setTotal(minutes * 60);
    setRemain(minutes * 60);
  };

  const resetToDefault = () => {
    clearCustomMinutes(questionId);
    setMinutes(defaultMinutes);
    setTotal(defaultMinutes * 60);
    setRemain(defaultMinutes * 60);
    setCustom(false);
  };

  const done = remain === 0;
  const state = running
    ? "计时中"
    : done
      ? "已结束"
      : remain === total
        ? "就绪"
        : "已暂停";

  return (
    <div className="timer">
      <div className="timer__main">
        <div className={`timer__clock${done ? " is-over" : ""}`}>
          {format(remain)}
        </div>
        <div className="timer__btns">
          <button
            type="button"
            className={`icobtn${running ? " is-on" : ""}`}
            aria-label={running ? "暂停" : "开始"}
            onClick={() => {
              if (done) {
                setRemain(total);
                setRunning(true);
                return;
              }
              setRunning((value) => !value);
            }}
          >
            {running ? (
              <Pause size={13} strokeWidth={1.8} />
            ) : (
              <Play size={13} strokeWidth={1.8} />
            )}
          </button>
          <button
            type="button"
            className="icobtn"
            aria-label="复位"
            onClick={reset}
          >
            <RotateCcw size={13} strokeWidth={1.8} />
          </button>
        </div>
      </div>

      <div className="timer__bar">
        <i
          data-state={remain <= 10 ? "danger" : "normal"}
          style={{ width: `${total ? (remain / total) * 100 : 0}%` }}
        />
      </div>

      <div className="timer__set">
        <span>设定</span>
        <input
          type="number"
          min={MIN_MINUTES}
          max={MAX_MINUTES}
          value={minutes}
          disabled={running}
          onChange={(event) => {
            const next = Math.max(
              MIN_MINUTES,
              Math.min(
                MAX_MINUTES,
                Math.round(Number(event.target.value)) || defaultMinutes,
              ),
            );
            setMinutes(next);
            setTotal(next * 60);
            setRemain(next * 60);
            writeCustomMinutes(questionId, next);
            setCustom(true);
          }}
        />
        <span>分钟</span>
        {custom && (
          <button
            type="button"
            className="timer__reset"
            disabled={running}
            onClick={resetToDefault}
          >
            <RotateCcw size={10} strokeWidth={1.8} />
            恢复默认
          </button>
        )}
        <span className="timer__state">{state}</span>
      </div>
    </div>
  );
}
