using System.Globalization;
using System.Text.Json;

record NotificationSettings(bool Actions = false, int Minutes = 15, string? Weekly = null, string? Measurement = null)
{
    [System.Text.Json.Serialization.JsonIgnore]
    public bool Valid => (Actions || Weekly != null || Measurement != null)
        && Minutes is 0 or 5 or 10 or 15 or 30 or 60 or 120
        && (Weekly == null || NotificationSchedule.Clock(Weekly, out _))
        && (Measurement == null || NotificationSchedule.Clock(Measurement, out _));
}

record DeviceSettings(bool ShowNames = true, string? QuietFrom = null, string? QuietTo = null)
{
    [System.Text.Json.Serialization.JsonIgnore]
    public bool Valid => QuietFrom == null && QuietTo == null ||
        NotificationSchedule.Clock(QuietFrom, out _) && NotificationSchedule.Clock(QuietTo, out _) && QuietFrom != QuietTo;

    public bool Quiet(DateTime local)
    {
        if (QuietFrom == null || QuietTo == null) return false;
        var time = local.ToString("HH:mm",CultureInfo.InvariantCulture);
        var after = string.CompareOrdinal(time,QuietFrom) >= 0;
        var before = string.CompareOrdinal(time,QuietTo) < 0;
        return string.CompareOrdinal(QuietFrom,QuietTo) < 0 ? after && before : after || before;
    }
}

record Notice(string Kind, string Day, string? Time, string Title, string Body, string Summary)
{
    public static Notice Test { get; } = new("test","",null,"Пробное уведомление","Напоминания на этом устройстве работают.","");
    public string Tag => $"{Kind}-{Day}-{Time}";
}
record ScheduledNotice(DateTimeOffset When, Notice Message);

// Keep these rules in sync with plan.js, measurement.js and review.js. Only the
// saved plan participates, so drafts and the local demo never schedule pushes.
sealed class NotificationSchedule
{
    static readonly CultureInfo Culture = CultureInfo.InvariantCulture;
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    static string Key(DateOnly day) => day.ToString("yyyy-MM-dd",Culture);
    static bool Date(string? value, out DateOnly day) => DateOnly.TryParseExact(value,"yyyy-MM-dd",Culture,DateTimeStyles.None,out day);
    public static bool Clock(string? value, out TimeOnly time) => TimeOnly.TryParseExact(value,"HH:mm",Culture,DateTimeStyles.None,out time);
    static int Weekday(DateOnly date) => ((int)date.DayOfWeek+6)%7;

    record Effort(string Unit);
    record ActionItem(string Goal, string Title, string? Time, string Start, string? Until, int[] Days,
        string[]? Done, Effort? Effort, Dictionary<string,decimal[]>? Entries, bool Remind = true)
    {
        public bool Scheduled(DateOnly day, string key) => Days != null && !string.IsNullOrEmpty(Start)
            && string.CompareOrdinal(key,Start)>=0 && (string.IsNullOrEmpty(Until) || string.CompareOrdinal(key,Until)<=0)
            && (Days.Length == 0 ? key == Start : Days.Contains(Weekday(day)));
        decimal[]? Entry(string key) => Entries?.GetValueOrDefault(key);
        public bool Recorded(string key) => Done?.Contains(key)==true || Entry(key)!=null;
        public bool Complete(string key) => Done?.Contains(key)==true ||
            Effort!=null && Entry(key) is [var actual,var target] && actual>=target;
        public string Progress(string key)
        {
            if (Effort!=null && Entry(key) is [var actual,var target] && actual>0 && target>actual)
                return $" · осталось {(target-actual).ToString("0.###",Culture)} из {target} {Short(Effort.Unit)}";
            return "";
        }
    }

    record Goal(string Id, string Title, string Mode, string Frequency, string Unit, string Due, string FirstCheck)
    {
        public bool NeedsMeasurement(DateOnly day)
        {
            if (Mode=="sum" || Frequency=="event" || !Date(Due,out var due) || day>due) return false;
            if (day==due) return true;
            if (!Date(FirstCheck,out var anchor)) return Weekday(day)==6 && Frequency is not ("month" or "quarter");
            if (day<anchor) return false;
            if (Frequency is not ("month" or "quarter")) return day.DayOfWeek == anchor.DayOfWeek;
            var months = (day.Year-anchor.Year)*12 + day.Month-anchor.Month;
            return (Frequency=="month" || months%3==0) && anchor.AddMonths(months)==day;
        }
    }
    record Check(string? Unit, JsonElement Actual, JsonElement Decision);
    record Review(Dictionary<string,Check>? Checks);
    record Plan(ActionItem[] Tasks, Goal[] Goals, Dictionary<string,Review> Reviews);

    readonly Plan plan;
    readonly NotificationSettings settings;
    readonly DeviceSettings device;
    readonly TimeZoneInfo zone;
    readonly HashSet<string> sent;

    public NotificationSchedule(string? json, NotificationSettings settings, DeviceSettings device, TimeZoneInfo zone, HashSet<string> sent)
    {
        plan = json==null ? new([],[],[]) : JsonSerializer.Deserialize<Plan>(json,Json) ?? throw new JsonException();
        this.settings = settings;
        this.device = device;
        this.zone = zone;
        this.sent = sent;
    }

    static string Short(string? name)
    {
        var text = (name ?? "").ReplaceLineEndings(" ").Trim();
        return text.Length <= 92 ? text : text[..(char.IsHighSurrogate(text[90]) ? 90 : 91)]+"…";
    }
    static string Count(int n, string one, string few, string many)
    {
        var word = n%100 is 11 or 12 or 13 or 14 ? many : (n%10) switch {1=>one,2 or 3 or 4=>few,_=>many};
        return $"{n} {word}";
    }
    static string List(string[] names) =>
        string.Join("\n",names.Take(3)) + (names.Length>3 ? $"\nЕщё {names.Length-3}" : "");

    Notice ActionNotice(DateOnly date, string time, DateTimeOffset when, ActionItem[] tasks)
    {
        var key = Key(date);
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(when,zone).DateTime);
        var start = (date==today ? "Сегодня в " : "Завтра в ")+time;
        var summary = Count(tasks.Length,"действие","действия","действий");
        if (!device.ShowNames) return new("actions",key,time,summary,start,summary);
        if (tasks.Length==1) return new("actions",key,time,Short(tasks[0].Title),start+tasks[0].Progress(key),summary);
        var names = tasks.Select(t=>Short(t.Title)+t.Progress(key)).ToArray();
        return new("actions",key,time,$"{start} · {summary}",List(names),summary);
    }

    Notice? ReviewNotice(DateOnly sunday)
    {
        var monday = sunday.AddDays(-6);
        var checks = plan.Reviews.GetValueOrDefault(Key(monday))?.Checks;
        int total = 0, done = 0;
        foreach (var task in plan.Tasks)
        {
            if (checks?.GetValueOrDefault(task.Goal)?.Decision.ValueKind==JsonValueKind.Object) continue;
            for (var date = monday; date<=sunday; date=date.AddDays(1))
            {
                var key = Key(date);
                if (!task.Scheduled(date,key) && !task.Recorded(key)) continue;
                total++;
                if (task.Complete(key)) done++;
            }
        }
        return total==0 ? null : new("weekly",Key(sunday),null,"Время подвести итоги недели",
            $"Выполнено {done} из {total}. Разберите цели, по которым ещё нет решения.", "Недельный разбор");
    }

    Notice? MeasurementNotice(DateOnly date)
    {
        var checks = plan.Reviews.GetValueOrDefault(Key(date.AddDays(-Weekday(date))))?.Checks;
        var names = plan.Goals.Where(g=>{
            var check = checks?.GetValueOrDefault(g.Id);
            return g.NeedsMeasurement(date) && !(check?.Unit==g.Unit && check?.Actual.ValueKind==JsonValueKind.Number);
        }).Select(g=>Short(g.Title)).ToArray();
        if (names.Length==0) return null;
        var summary = Count(names.Length,"замер","замера","замеров");
        var title = names.Length==1 ? "Запишите результат" : "Запишите результаты";
        return new("measurement",Key(date),null,title,device.ShowNames ? List(names) : summary,summary);
    }

    DateTimeOffset? Instant(DateOnly day, TimeOnly time)
    {
        var local = day.ToDateTime(time);
        if (zone.IsInvalidTime(local)) return null;
        return new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(local,zone));
    }

    IEnumerable<ScheduledNotice> ForDay(DateOnly date,DateTimeOffset minute,DateTimeOffset end)
    {
        var key = Key(date);
        bool Eligible(DateTimeOffset when) => when>=minute && when<end &&
            !device.Quiet(TimeZoneInfo.ConvertTime(when,zone).DateTime);

        if (settings.Actions)
        {
            foreach (var group in plan.Tasks.Where(t=>t.Remind && !string.IsNullOrEmpty(t.Time)
                && t.Scheduled(date,key) && !t.Complete(key)).GroupBy(t=>t.Time!))
            {
                if (!Clock(group.Key,out var time) || Instant(date,time) is not {} start || start<minute) continue;
                var when = start.AddMinutes(-settings.Minutes);
                // A late addition gets one chance at the start. Quiet hours never produce a deferred alert.
                if (device.Quiet(TimeZoneInfo.ConvertTime(when,zone).DateTime)) continue;
                if (when<minute) when=start;
                if (!Eligible(when)) continue;
                yield return new(when,ActionNotice(date,group.Key,when,group.ToArray()));
            }
        }
        if (Weekday(date)==6 && Clock(settings.Weekly,out var weekly) && Instant(date,weekly) is {} w
            && Eligible(w) && ReviewNotice(date) is {} review) yield return new(w,review);
        if (Clock(settings.Measurement,out var check) && Instant(date,check) is {} c
            && Eligible(c) && MeasurementNotice(date) is {} measurement) yield return new(c,measurement);
    }

    // Preview and delivery use exactly the same filtering, including tomorrow's early actions.
    public IEnumerable<ScheduledNotice> Upcoming(DateTimeOffset now, bool preview = false)
    {
        var minute = now.AddTicks(-(now.Ticks%TimeSpan.TicksPerMinute));
        var end = preview ? minute.AddDays(100) : minute.AddMinutes(1);
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(minute,zone).DateTime);
        var last = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(end.AddMinutes(settings.Minutes),zone).DateTime);
        ScheduledNotice? first = null;
        for (var date=today; date<=last; date=date.AddDays(1))
        {
            foreach (var item in ForDay(date,minute,end))
            {
                if (sent.Contains(item.Message.Tag)) continue;
                if (!preview) yield return item;
                else if (first==null || item.When<first.When) first=item;
            }
            if (first!=null && date>today && date> DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(first.When,zone).DateTime)) break;
        }
        if (first!=null) yield return first;
    }
}
