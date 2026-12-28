using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace backend.Migrations
{
    /// <inheritdoc />
    public partial class RoutineAndLedger : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AvailabilityOverrides",
                columns: table => new
                {
                    UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    Minutes = table.Column<int>(type: "int", nullable: false),
                    MaxExtraMinutes = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AvailabilityOverrides", x => new { x.UserId, x.Date })
                        .Annotation("SqlServer:Clustered", false);
                    table.CheckConstraint("CK_Override", "[Minutes] BETWEEN 0 AND 1440 AND [MaxExtraMinutes] BETWEEN 0 AND [Minutes] AND [Kind] BETWEEN 0 AND 4 AND ([Kind] <> 3 OR [Minutes] = 0)");
                    table.ForeignKey(
                        name: "FK_AvailabilityOverrides_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Habits",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    GroupMode = table.Column<int>(type: "int", nullable: false),
                    MaxExtraMinutes = table.Column<int>(type: "int", nullable: true),
                    MaxExtraUnits = table.Column<decimal>(type: "decimal(18,4)", precision: 18, scale: 4, nullable: true),
                    StartsOn = table.Column<DateOnly>(type: "date", nullable: false),
                    EndsOn = table.Column<DateOnly>(type: "date", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Habits", x => x.Id);
                    table.CheckConstraint("CK_Habit", "[EndsOn] >= [StartsOn] AND [MaxExtraMinutes] BETWEEN 0 AND 1440\nAND [MaxExtraUnits] >= 0 AND [Status] BETWEEN 0 AND 2 AND [GroupMode] BETWEEN 0 AND 2");
                    table.ForeignKey(
                        name: "FK_Habits_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "WeeklyAvailability",
                columns: table => new
                {
                    UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    Weekday = table.Column<int>(type: "int", nullable: false),
                    Minutes = table.Column<int>(type: "int", nullable: false),
                    MaxExtraMinutes = table.Column<int>(type: "int", nullable: false),
                    IsRestDay = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WeeklyAvailability", x => new { x.UserId, x.Weekday })
                        .Annotation("SqlServer:Clustered", false);
                    table.CheckConstraint("CK_Weekly", "[Minutes] BETWEEN 0 AND 1440 AND [MaxExtraMinutes] BETWEEN 0 AND [Minutes] AND [Weekday] BETWEEN 0 AND 6 AND ([IsRestDay] = 0 OR [Minutes] = 0)");
                    table.ForeignKey(
                        name: "FK_WeeklyAvailability_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "HabitActivities",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    HabitId = table.Column<long>(type: "bigint", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    Unit = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    Target = table.Column<decimal>(type: "decimal(18,4)", precision: 18, scale: 4, nullable: false),
                    MinimumChunk = table.Column<decimal>(type: "decimal(18,4)", precision: 18, scale: 4, nullable: false),
                    EstimatedMinutes = table.Column<int>(type: "int", nullable: false),
                    FirstPosition = table.Column<int>(type: "int", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_HabitActivities", x => x.Id);
                    table.CheckConstraint("CK_Activity", "[Target] > 0 AND [MinimumChunk] > 0 AND [MinimumChunk] <= [Target]\nAND [EstimatedMinutes] BETWEEN 0 AND 1440 AND [Kind] BETWEEN 0 AND 2\nAND ([Kind] <> 2 OR [MinimumChunk] = [Target])\nAND ([Kind] <> 1 OR ([FirstPosition] IS NOT NULL AND [FirstPosition] > 0))");
                    table.ForeignKey(
                        name: "FK_HabitActivities_Habits_HabitId",
                        column: x => x.HabitId,
                        principalTable: "Habits",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "HabitSchedules",
                columns: table => new
                {
                    HabitId = table.Column<long>(type: "bigint", nullable: false),
                    Weekday = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_HabitSchedules", x => new { x.HabitId, x.Weekday });
                    table.CheckConstraint("CK_Schedule", "[Weekday] BETWEEN 0 AND 6");
                    table.ForeignKey(
                        name: "FK_HabitSchedules_Habits_HabitId",
                        column: x => x.HabitId,
                        principalTable: "Habits",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ActivityLogs",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ActivityId = table.Column<long>(type: "bigint", nullable: false),
                    CompletedOn = table.Column<DateOnly>(type: "date", nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(18,4)", precision: 18, scale: 4, nullable: false),
                    Version = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ActivityLogs", x => x.Id);
                    table.UniqueConstraint("AK_ActivityLogs_Id_ActivityId", x => new { x.Id, x.ActivityId });
                    table.CheckConstraint("CK_Log", "[Quantity] >= 0");
                    table.ForeignKey(
                        name: "FK_ActivityLogs_HabitActivities_ActivityId",
                        column: x => x.ActivityId,
                        principalTable: "HabitActivities",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "DailyObligations",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ActivityId = table.Column<long>(type: "bigint", nullable: false),
                    OriginalDate = table.Column<DateOnly>(type: "date", nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(18,4)", precision: 18, scale: 4, nullable: false),
                    Remaining = table.Column<decimal>(type: "decimal(18,4)", precision: 18, scale: 4, nullable: false),
                    FirstPosition = table.Column<int>(type: "int", nullable: true),
                    Disposition = table.Column<int>(type: "int", nullable: false),
                    ClosedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    Version = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DailyObligations", x => x.Id);
                    table.UniqueConstraint("AK_DailyObligations_Id_ActivityId", x => new { x.Id, x.ActivityId });
                    table.CheckConstraint("CK_Balance", "[Quantity] > 0 AND [Remaining] BETWEEN 0 AND [Quantity] AND [Disposition] BETWEEN 0 AND 5");
                    table.ForeignKey(
                        name: "FK_DailyObligations_HabitActivities_ActivityId",
                        column: x => x.ActivityId,
                        principalTable: "HabitActivities",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RecoveryRules",
                columns: table => new
                {
                    ActivityId = table.Column<long>(type: "bigint", nullable: false),
                    Policy = table.Column<int>(type: "int", nullable: false),
                    WindowDays = table.Column<int>(type: "int", nullable: true),
                    MaxExtraUnits = table.Column<decimal>(type: "decimal(18,4)", precision: 18, scale: 4, nullable: true),
                    EligibleDays = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RecoveryRules", x => x.ActivityId);
                    table.CheckConstraint("CK_Recovery", "[Policy] BETWEEN 0 AND 2 AND [WindowDays] > 0 AND [MaxExtraUnits] >= 0\nAND [EligibleDays] BETWEEN 0 AND 127\nAND ([Policy] <> 2 OR ([WindowDays] IS NOT NULL AND [EligibleDays] > 0))");
                    table.ForeignKey(
                        name: "FK_RecoveryRules_HabitActivities_ActivityId",
                        column: x => x.ActivityId,
                        principalTable: "HabitActivities",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ActivityCredits",
                columns: table => new
                {
                    LogId = table.Column<long>(type: "bigint", nullable: false),
                    ObligationId = table.Column<long>(type: "bigint", nullable: false),
                    FirstPosition = table.Column<int>(type: "int", nullable: false),
                    ActivityId = table.Column<long>(type: "bigint", nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(18,4)", precision: 18, scale: 4, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ActivityCredits", x => new { x.LogId, x.ObligationId, x.FirstPosition });
                    table.CheckConstraint("CK_Credit", "[Quantity] > 0 AND [FirstPosition] >= 0");
                    table.ForeignKey(
                        name: "FK_ActivityCredits_ActivityLogs_LogId_ActivityId",
                        columns: x => new { x.LogId, x.ActivityId },
                        principalTable: "ActivityLogs",
                        principalColumns: new[] { "Id", "ActivityId" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ActivityCredits_DailyObligations_ObligationId_ActivityId",
                        columns: x => new { x.ObligationId, x.ActivityId },
                        principalTable: "DailyObligations",
                        principalColumns: new[] { "Id", "ActivityId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RecoveryAllocations",
                columns: table => new
                {
                    ObligationId = table.Column<long>(type: "bigint", nullable: false),
                    ScheduledFor = table.Column<DateOnly>(type: "date", nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(18,4)", precision: 18, scale: 4, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RecoveryAllocations", x => new { x.ObligationId, x.ScheduledFor });
                    table.CheckConstraint("CK_Allocation", "[Quantity] > 0");
                    table.ForeignKey(
                        name: "FK_RecoveryAllocations_DailyObligations_ObligationId",
                        column: x => x.ObligationId,
                        principalTable: "DailyObligations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ActivityCredits_LogId_ActivityId",
                table: "ActivityCredits",
                columns: new[] { "LogId", "ActivityId" });

            migrationBuilder.CreateIndex(
                name: "IX_ActivityCredits_ObligationId_ActivityId",
                table: "ActivityCredits",
                columns: new[] { "ObligationId", "ActivityId" });

            migrationBuilder.CreateIndex(
                name: "IX_ActivityLogs_ActivityId_CompletedOn",
                table: "ActivityLogs",
                columns: new[] { "ActivityId", "CompletedOn" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_DailyObligations_ActivityId_OriginalDate",
                table: "DailyObligations",
                columns: new[] { "ActivityId", "OriginalDate" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_HabitActivities_HabitId",
                table: "HabitActivities",
                column: "HabitId");

            migrationBuilder.CreateIndex(
                name: "IX_Habits_UserId_Status",
                table: "Habits",
                columns: new[] { "UserId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_RecoveryAllocations_ScheduledFor",
                table: "RecoveryAllocations",
                column: "ScheduledFor");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ActivityCredits");

            migrationBuilder.DropTable(
                name: "AvailabilityOverrides");

            migrationBuilder.DropTable(
                name: "HabitSchedules");

            migrationBuilder.DropTable(
                name: "RecoveryAllocations");

            migrationBuilder.DropTable(
                name: "RecoveryRules");

            migrationBuilder.DropTable(
                name: "WeeklyAvailability");

            migrationBuilder.DropTable(
                name: "ActivityLogs");

            migrationBuilder.DropTable(
                name: "DailyObligations");

            migrationBuilder.DropTable(
                name: "HabitActivities");

            migrationBuilder.DropTable(
                name: "Habits");
        }
    }
}
