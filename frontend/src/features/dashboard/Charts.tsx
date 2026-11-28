/**
 * Dashboard charts (Recharts). Each chart is wrapped in a figure with a text
 * alternative: a screen-reader table carries the same numbers as the picture.
 */
import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useI18n } from "../../localization/I18nProvider";
import { formatDate } from "../../localization/languageManager";
import type { Dashboard } from "../../types/api";

const AXIS = { fontSize: 12, fill: "#5B6770" };
const GRID = "#E5E0D8";

function ChartFigure({
  title,
  height,
  children,
  table,
}: {
  title: string;
  height: number;
  children: ReactNode;
  table: { head: string[]; rows: (string | number)[][] };
}) {
  return (
    <figure>
      <figcaption className="mb-3 font-semibold">{title}</figcaption>
      <div aria-hidden="true" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            {table.head.map((cell) => (
              <th key={cell} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export function ScoreHistoryChart({ history }: { history: Dashboard["score_history"] }) {
  const { t } = useI18n();
  const literacy = t("scores.literacy");
  const confidence = t("scores.confidence");
  const data = history.map((point) => ({
    date: formatDate(point.at),
    [literacy]: point.literacy,
    [confidence]: point.confidence,
  }));
  return (
    <ChartFigure
      title={t("dashboard.charts.history")}
      height={220}
      table={{
        head: [t("common.date"), literacy, confidence],
        rows: history.map((point) => [formatDate(point.at), point.literacy, point.confidence]),
      }}
    >
      <LineChart data={data} margin={{ top: 5, right: 12, left: -18, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
        <YAxis domain={[0, 100]} tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 13 }} />
        {/* Different dash patterns as well as colours, so lines differ without colour. */}
        <Line type="monotone" dataKey={literacy} stroke="#0F5F5C" strokeWidth={2.5} dot={{ r: 4 }} />
        <Line
          type="monotone"
          dataKey={confidence}
          stroke="#B8472B"
          strokeWidth={2.5}
          strokeDasharray="6 4"
          dot={{ r: 4 }}
        />
      </LineChart>
    </ChartFigure>
  );
}

export function TopicChart({ topics }: { topics: Record<string, number> }) {
  const { t } = useI18n();
  const data = Object.entries(topics).map(([topic, value]) => ({
    topic: t(`topics.${topic}`),
    value,
  }));
  return (
    <ChartFigure
      title={t("dashboard.charts.topics")}
      height={Math.max(220, data.length * 30)}
      table={{
        head: [t("common.topic"), t("dashboard.charts.signal")],
        rows: data.map((row) => [row.topic, row.value]),
      }}
    >
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 8, bottom: 0 }}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis type="number" domain={[0, 100]} tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis type="category" dataKey="topic" width={104} tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip cursor={{ fill: "#DCEDEB" }} />
        <Bar dataKey="value" name={t("dashboard.charts.signal")} fill="#0F5F5C" radius={[0, 6, 6, 0]} barSize={14} />
      </BarChart>
    </ChartFigure>
  );
}

export function CategoryProgressChart({ categories }: { categories: Dashboard["learning"]["by_category"] }) {
  const { t } = useI18n();
  const done = t("learning.completed");
  const remaining = t("learning.remaining");
  const data = categories.map((item) => ({
    category: t(`categories.${item.category}`),
    [done]: item.completed,
    [remaining]: item.total - item.completed,
  }));
  return (
    <ChartFigure
      title={t("dashboard.charts.learning")}
      height={Math.max(220, data.length * 32)}
      table={{
        head: [t("common.topic"), done, remaining],
        rows: categories.map((item) => [
          t(`categories.${item.category}`),
          item.completed,
          item.total - item.completed,
        ]),
      }}
    >
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 8, bottom: 0 }}>
        <XAxis type="number" allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis type="category" dataKey="category" width={120} tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip cursor={{ fill: "#FAF6F0" }} />
        <Legend wrapperStyle={{ fontSize: 13 }} />
        <Bar dataKey={done} stackId="a" fill="#0F5F5C" barSize={14} />
        <Bar dataKey={remaining} stackId="a" fill="#DCEDEB" radius={[0, 6, 6, 0]} barSize={14} />
      </BarChart>
    </ChartFigure>
  );
}
