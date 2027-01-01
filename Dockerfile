FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src
COPY Amgdl.csproj ./
RUN dotnet restore Amgdl.csproj
COPY . .
RUN dotnet publish Amgdl.csproj -c Release --no-restore -o /out -p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:11.0
WORKDIR /app
COPY --from=build /out ./
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --start-interval=2s --retries=3 \
    CMD ["dotnet", "Amgdl.dll", "--healthcheck"]
ENTRYPOINT ["dotnet", "Amgdl.dll"]
