FROM node:24-alpine AS web
WORKDIR /src/web
COPY web/package*.json ./
RUN npm ci --no-fund --no-audit
COPY web/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src
COPY Amgdl.csproj ./
RUN dotnet restore Amgdl.csproj
COPY *.cs ./
COPY --from=web /src/wwwroot ./wwwroot
RUN dotnet publish Amgdl.csproj -c Release --no-restore -o /out -p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:11.0
WORKDIR /app
COPY --from=build /out ./
ENV ASPNETCORE_HTTP_PORTS=8080
RUN mkdir /app/data && chown "$APP_UID" /app/data
EXPOSE 8080
USER $APP_UID
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --start-interval=2s --retries=3 \
    CMD ["dotnet", "Amgdl.dll", "--healthcheck"]
ENTRYPOINT ["dotnet", "Amgdl.dll"]
