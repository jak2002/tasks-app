import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

import "./TaskCharts.css";

export default function TaskCharts({
  tasks = [],
  activities = [],
  upcomingTasks = [],
  overdueTasks = [],
}) {
  const completedTasks = tasks.filter(
    (task) => task.completed
  ).length;

  const pendingTasks =
    tasks.length - completedTasks;

  const completionData = [
    {
      name: "Completed",
      value: completedTasks,
    },
    {
      name: "Pending",
      value: pendingTasks,
    },
  ];

  const priorityData = [
    {
      name: "High",
      value: tasks.filter(
        (task) =>
          task.priority === "High"
      ).length,
    },
    {
      name: "Medium",
      value: tasks.filter(
        (task) =>
          task.priority === "Medium"
      ).length,
    },
    {
      name: "Low",
      value: tasks.filter(
        (task) =>
          task.priority === "Low"
      ).length,
    },
  ];

  const archiveData = [
    {
      name: "Active",
      value: tasks.filter(
        (task) => !task.archived
      ).length,
    },
    {
      name: "Archived",
      value: tasks.filter(
        (task) => task.archived
      ).length,
    },
  ];

  const dueData = [
    {
      name: "Due Soon",
      value: upcomingTasks.length,
    },
    {
      name: "Overdue",
      value: overdueTasks.length,
    },
  ];

  const categoryMap = {};

  tasks.forEach((task) => {
    const category =
      task.category || "Other";

    categoryMap[category] =
      (categoryMap[category] || 0) + 1;
  });

  const categoryData =
    Object.entries(categoryMap).map(
      ([name, value]) => ({
        name,
        value,
      })
    );

  const activityData = [
    {
      action: "Create",
      count:
        activities.filter((a) =>
          a.action?.includes(
            "Created"
          )
        ).length,
    },
    {
      action: "Update",
      count:
        activities.filter((a) =>
          a.action?.includes(
            "Updated"
          )
        ).length,
    },
    {
      action: "Complete",
      count:
        activities.filter((a) =>
          a.action?.includes(
            "Completed"
          )
        ).length,
    },
    {
      action: "Delete",
      count:
        activities.filter((a) =>
          a.action?.includes(
            "Deleted"
          )
        ).length,
    },
  ];

  return (
    <div className="charts-container">
      <div className="chart-card">
        <h3>Completion Status</h3>

        <ResponsiveContainer
          width="100%"
          height={300}
        >
          <PieChart>
            <Pie
              data={completionData}
              dataKey="value"
              outerRadius={100}
              label
            >
              <Cell fill="#10b981" />
              <Cell fill="#ef4444" />
            </Pie>

            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="chart-card">
        <h3>Priority Distribution</h3>

        <ResponsiveContainer
          width="100%"
          height={300}
        >
          <BarChart data={priorityData}>
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />

            <Bar
              dataKey="value"
              fill="#2563eb"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="chart-card">
        <h3>Tasks by Category</h3>

        <ResponsiveContainer
          width="100%"
          height={300}
        >
          <BarChart
            data={categoryData}
          >
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />

            <Bar
              dataKey="value"
              fill="#7c3aed"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="chart-card">
        <h3>Archived vs Active</h3>

        <ResponsiveContainer
          width="100%"
          height={300}
        >
          <PieChart>
            <Pie
              data={archiveData}
              dataKey="value"
              outerRadius={100}
              label
            >
              <Cell fill="#3b82f6" />
              <Cell fill="#f59e0b" />
            </Pie>

            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="chart-card">
        <h3>Due Tasks</h3>

        <ResponsiveContainer
          width="100%"
          height={300}
        >
          <BarChart data={dueData}>
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />

            <Bar
              dataKey="value"
              fill="#f97316"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="chart-card">
        <h3>Activity Chart</h3>

        <ResponsiveContainer
          width="100%"
          height={300}
        >
          <BarChart
            data={activityData}
          >
            <XAxis
              dataKey="action"
            />

            <YAxis />

            <Tooltip />

            <Bar
              dataKey="count"
              fill="#10b981"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}